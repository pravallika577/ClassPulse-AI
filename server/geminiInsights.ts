import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { TeachingInsight } from '../src/types/classpulse.ts';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Check your Settings > Secrets panel to enable live AI insights, or continue using Local Explainable Rules offline.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

interface GeminiInsightRaw {
  category: TeachingInsight['category'];
  priority: TeachingInsight['priority'];
  title: string;
  explanation: string;
  recommendation: string;
  evidence: string;
  dataBasis: TeachingInsight['dataBasis'];
}

export async function generateStructuredTeachingInsights(
  anonymizedSummaryJson: string
): Promise<TeachingInsight[]> {
  const ai = getClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are ClassPulse AI, a privacy-preserving educational intelligence assistant. Using ONLY the anonymized classroom aggregate statistics provided (no individual student names, images, or audio exist), generate exactly 4 practical, evidence-backed teaching insights covering: Session Summary, Participation Trend, Interaction Suggestion, and Teacher Recommendation. Never speculate on individual student emotions, mental states, or attention from faces. Clearly indicate when metrics come from simulated demonstration sessions.',
    input: `Analyze this anonymized classroom telemetry summary and generate 4 structured insights:\n\n${anonymizedSummaryJson}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              enum: [
                'Session Summary',
                'Participation Trend',
                'Attendance',
                'Interaction Suggestion',
                'Teacher Recommendation',
              ],
            },
            priority: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
            },
            title: { type: 'string' },
            explanation: { type: 'string' },
            recommendation: { type: 'string' },
            evidence: { type: 'string' },
            dataBasis: {
              type: 'string',
              enum: ['Local Attendance', 'Simulated Engagement', 'Combined Local & Demo'],
            },
          },
          required: [
            'category',
            'priority',
            'title',
            'explanation',
            'recommendation',
            'evidence',
            'dataBasis',
          ],
        },
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty response while generating insights.');
  }
  const parsed = JSON.parse(text) as GeminiInsightRaw[];
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Gemini returned an unexpected JSON structure.');
  }

  const now = new Date().toISOString();
  return parsed.slice(0, 4).map((item) => ({
    id: `GEM-${crypto.randomUUID().slice(0, 8)}`,
    category: item.category,
    priority: item.priority,
    title: item.title,
    explanation: item.explanation,
    recommendation: item.recommendation,
    evidence: item.evidence,
    dataBasis: item.dataBasis,
    source: 'gemini-ai',
    status: 'active',
    createdAt: now,
  }));
}

export async function askClassroomAssistant(
  question: string,
  anonymizedSummaryJson: string
): Promise<string> {
  const ai = getClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are ClassPulse AI, a concise teaching analytics assistant. Answer the educator in 2-5 short, practical sentences or bullet points using strictly the anonymized aggregate classroom metrics provided. Never claim to identify individual student names, emotions, faces, or raw audio recordings. Clearly mention if a referenced metric is simulated demo data.',
    input: `Anonymized Classroom Context:\n${anonymizedSummaryJson}\n\nEducator Question: ${question}`,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty answer. Please try rephrasing your question.');
  }
  return text;
}
