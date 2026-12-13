import React, { useEffect, useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { authPreviewSignIn, authSignInEmail, authSignUpEmail } from '../../lib/api.ts';
import { Button, Card, Field, Input, Select, SegmentedTabs } from '../ui/Primitives.tsx';

interface DirectoryData {
  institutions: Array<{ id: string; name: string; shortCode: string }>;
  sections: Array<{ id: string; name: string; code: string }>;
}

interface PreviewAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  institutionCode: string;
  sectionCode: string;
}

export function AuthScreen({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [institutionId, setInstitutionId] = useState('inst-fit');
  const [sectionId, setSectionId] = useState('sec-se-3a');
  const [directory, setDirectory] = useState<DirectoryData>({ institutions: [], sections: [] });
  const [previewAccounts, setPreviewAccounts] = useState<{
    enabled: boolean;
    accounts: PreviewAccount[];
  }>({ enabled: false, accounts: [] });
  const [imgFailed, setImgFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/directory')
      .then((r) => r.json())
      .then((res) => {
        if (res?.ok && res.data) {
          setDirectory({
            institutions: res.data.institutions ?? [],
            sections: res.data.sections ?? [],
          });
        }
      })
      .catch(() => {});

    fetch('/api/preview-accounts')
      .then((r) => r.json())
      .then((res) => {
        if (res?.ok && res.data) {
          setPreviewAccounts(res.data);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await authSignInEmail(email.trim(), password);
      } else {
        await authSignUpEmail({
          name: name.trim(),
          email: email.trim(),
          password,
          institutionId,
          sectionId,
          studentCode: studentCode.trim() || undefined,
        });
      }
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickSignIn(acc: PreviewAccount) {
    setError(null);
    setBusy(true);
    try {
      await authPreviewSignIn(acc.email);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#111111]">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 lg:grid-cols-12 lg:items-stretch">
        {/* Left Editorial Panel (Desktop) / Compact Brand Header (Mobile) */}
        <div className="flex flex-col justify-between border-b border-[#E7E0D7] px-5 py-6 lg:col-span-5 lg:border-b-0 lg:border-r lg:px-10 lg:py-10">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#111111] text-[#FAF7F2]">
                <GraduationCap className="h-5 w-5" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight">CLASSFLOW</span>
            </div>

            <h1 className="mt-6 font-display text-2xl font-bold leading-tight tracking-tight text-[#111111] [text-wrap:balance] lg:mt-10 lg:text-4xl">
              Better connected. Better organized. Better together.
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[#66615B]">
              One calm coordination space linking students, class representatives, and faculty across sections, requests, and coursework.
            </p>
          </div>

          <div className="mt-6 hidden overflow-hidden rounded-2xl border border-[#E7E0D7] bg-[#F2EEE7] lg:block">
            {!imgFailed ? (
              <img
                src="/src/assets/images/auth_campus_study_1797185279147.jpg"
                alt="University students collaborating in a sunlit campus library atrium"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-72 w-full object-cover"
              />
            ) : (
              <div className="flex h-64 items-center justify-center p-8 text-center">
                <p className="font-display text-sm font-medium text-[#66615B]">
                  University Coordination Workspace
                </p>
              </div>
            )}
            <div className="border-t border-[#E7E0D7] bg-white px-4 py-3 text-xs text-[#66615B]">
              Multi-institution · Role-verified access · DRIFT & Flow Coordination
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="flex flex-col justify-center px-5 py-8 sm:px-8 lg:col-span-7 lg:px-14">
          <div className="mx-auto w-full max-w-md space-y-6">
            <div className="flex items-center justify-between gap-4">
              <SegmentedTabs
                value={mode}
                onChange={(val) => {
                  setMode(val);
                  setError(null);
                }}
                items={[
                  { value: 'signin', label: 'Sign In' },
                  { value: 'signup', label: 'Create Student Account' },
                ]}
              />
            </div>

            <Card>
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <>
                    <Field label="Full Name" htmlFor="auth-name">
                      <Input
                        id="auth-name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Jordan Rivera"
                      />
                    </Field>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Institution" htmlFor="auth-inst">
                        <Select
                          id="auth-inst"
                          value={institutionId}
                          onChange={(e) => setInstitutionId(e.target.value)}
                        >
                          {directory.institutions.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.shortCode} · {i.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Section" htmlFor="auth-sec">
                        <Select
                          id="auth-sec"
                          value={sectionId}
                          onChange={(e) => setSectionId(e.target.value)}
                        >
                          {directory.sections.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} · {s.name}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <Field label="Student ID (Optional)" htmlFor="auth-code">
                      <Input
                        id="auth-code"
                        value={studentCode}
                        onChange={(e) => setStudentCode(e.target.value)}
                        placeholder="e.g. FIT-2026-088"
                      />
                    </Field>
                  </>
                )}

                <Field label="University Email" htmlFor="auth-email">
                  <Input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@frontiertech.edu"
                  />
                </Field>

                <Field
                  label="Password"
                  htmlFor="auth-password"
                  hint={mode === 'signup' ? 'Minimum 8 characters.' : undefined}
                >
                  <Input
                    id="auth-password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                </Field>

                {error && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                    {error}
                  </p>
                )}

                <Button type="submit" variant="primary" fullWidth disabled={busy}>
                  <span>{busy ? 'Signing in...' : mode === 'signin' ? 'Sign In to ClassFlow' : 'Create Student Account'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </Card>

            {previewAccounts.enabled && previewAccounts.accounts.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-[#66615B]">
                  <span className="font-semibold text-[#111111]">Role-Verified Workspace Accounts</span>
                  <span>One-click development preview</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {previewAccounts.accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickSignIn(acc)}
                      className="flex min-h-[48px] flex-col items-start justify-center rounded-xl border border-[#E7E0D7] bg-white px-3.5 py-2 text-left transition-colors hover:border-[#111111] hover:bg-[#FAF7F2] disabled:opacity-50"
                    >
                      <span className="text-xs font-semibold text-[#111111]">{acc.name}</span>
                      <span className="font-mono text-[11px] text-[#66615B]">
                        {acc.role} · {acc.institutionCode} {acc.sectionCode}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
