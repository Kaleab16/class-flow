import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export interface AssistantContextPayload {
  userName: string;
  role: string;
  sectionName: string;
  announcementsSummary: string;
  responsibilitiesSummary: string;
  groupsSummary: string;
  flowSummary?: string;
}

export interface AssistantReply {
  text: string;
  source: 'gemini' | 'deterministic_fallback';
  model?: string;
}

export async function generateRoleAwareAssistantReply(params: {
  apiKey?: string;
  mode: string;
  prompt: string;
  context: AssistantContextPayload;
}): Promise<AssistantReply> {
  const key = params.apiKey?.trim();
  const isPlaceholder = !key || key === 'MY_GEMINI_API_KEY';

  if (!isPlaceholder) {
    try {
      const ai = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = [
        'You are the ClassFlow Academic Coordination Assistant.',
        'Be concise, practical, human-centered, and grounded strictly in the verified workspace context below.',
        'Never invent assignments, grades, or skills that are not in the context.',
        'If asked about academic policy or exceptions, remind the user that final academic decisions rest with the course instructor.',
        `Active User: ${params.context.userName} (${params.context.role}) in ${params.context.sectionName}.`,
        `Announcements:\n${params.context.announcementsSummary || 'None'}`,
        `Responsibilities & Deadlines:\n${params.context.responsibilitiesSummary || 'None'}`,
        `Groups:\n${params.context.groupsSummary || 'None'}`,
        params.context.flowSummary ? `Flow Coordinator Context:\n${params.context.flowSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Mode: ${params.mode}\nUser Request: ${params.prompt}`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const text = response.text?.trim();
      if (text) {
        return { text, source: 'gemini', model: 'gemini-4-hydrogen' };
      }
    } catch (err) {
      console.warn('Gemini assistant fallback activated:', err instanceof Error ? err.message : 'Upstream error');
    }
  }

  return {
    text: buildDeterministicFallback(params.mode, params.prompt, params.context),
    source: 'deterministic_fallback',
  };
}

function buildDeterministicFallback(mode: string, prompt: string, ctx: AssistantContextPayload): string {
  switch (mode) {
    case 'explain_announcement':
      return `Here is a plain-language summary of your latest announcements in ${ctx.sectionName}:\n\n${ctx.announcementsSummary || 'No recent announcements found in your section.'}\n\nNext step: Open Announcements to read full details and mark acknowledgment if requested by your instructor.`;
    case 'summarize_responsibilities':
      return `Upcoming responsibilities for ${ctx.userName}:\n\n${ctx.responsibilitiesSummary || 'You have no open tasks or pending deliverables right now.'}\n\nFocus first on items due within the next 48 hours and update your status as you make progress.`;
    case 'explain_group_progress':
      return `Current group status:\n\n${ctx.groupsSummary || 'You are not assigned to a published group yet.'}\n\nCoordinate directly inside My Groups so every member sees handoffs clearly.`;
    case 'prepare_cv':
      return `Action–Context–Result CV template tailored to your coursework:\n\n• Built [system/artifact] for [course/project] using [tools], resulting in [measurable outcome such as test coverage or latency target].\n• Coordinated [group size]-person team deliverables across [milestone], keeping integration ahead of deadline.\n\nUse your Student Development "Career Preparation" module to refine these bullets with specific metrics.`;
    case 'recommend_lessons':
      return `Recommended Student Development focus areas based on your current workload:\n1. Time Management & Deadline Architecture — useful for keeping a 48-hour integration buffer.\n2. Clear Academic & Team Communication — helps structure concise Ask Permission requests and group check-ins.\n3. High-Trust Teamwork — clarifies handoffs before final submission.`;
    case 'draft_communication':
      return `Suggested Context–Ask–Timeline draft:\n\nSubject: [Course Code] — [Specific Topic]\n\nHello [Name],\nRegarding [brief context in 1–2 sentences], could we [specific request]? If helpful, I can follow up by [proposed date/time].\n\nBest regards,\n${ctx.userName}`;
    case 'explain_flow_plan':
      return `Flow Coordinator uses deterministic load balancing (counting active tasks and group responsibilities) and stated availability windows—never guessed skills.\n\n${ctx.flowSummary || 'Open Flow Coordinator to inspect each student load score and rationale.'}`;
    default:
      return `Working in offline assistant mode for ${ctx.userName} (${ctx.sectionName}).\n\n• Recent announcements: ${ctx.announcementsSummary ? 'Available in Announcements' : 'None pending'}\n• Open responsibilities: ${ctx.responsibilitiesSummary || 'Up to date'}\n• Prompt noted: "${prompt.slice(0, 120)}"\n\nYou can complete every ClassFlow workflow—announcements, private requests, group updates, and learning modules—directly from the workspace navigation.`;
  }
}
