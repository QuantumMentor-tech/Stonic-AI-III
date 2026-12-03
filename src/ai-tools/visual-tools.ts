import { ToolDefinition } from './types';

export const visualTools: ToolDefinition[] = [
  {
    name: 'generate_diagram',
    description: "Generate and display a professional diagram in the Visual Hub using Mermaid.js syntax. Use this whenever you want to visually explain a concept, process, flow, relationship, timeline, or data structure. The diagram appears immediately in the user's Visual Hub panel. Prefer this over text explanations when a visual would be clearer.",
    parameters: {
      type: 'OBJECT',
      properties: {
        mermaid_code: {
          type: 'STRING',
          description: 'Valid Mermaid.js v11 diagram code. Must start with a diagram type declaration on the first line: graph TD, flowchart LR, flowchart TD, mindmap, sequenceDiagram, erDiagram, classDiagram, stateDiagram-v2, gantt, pie title ..., timeline, quadrantChart. Use proper indentation and Mermaid v11 syntax. Keep node labels concise.',
        },
        diagram_type: {
          type: 'STRING',
          enum: ['flowchart', 'mindmap', 'sequence', 'er', 'class', 'state', 'gantt', 'pie', 'timeline', 'quadrant'],
          description: 'The type of diagram being generated. Used for the type badge in the Visual Hub header.',
        },
        title: {
          type: 'STRING',
          description: 'Optional human-readable title for the diagram, shown as a label in the Visual Hub.',
        },
      },
      required: ['mermaid_code'],
    },
  },
  {
    name: 'generate_image',
    description: 'Generate an AI image using Imagen and display it in the Visual Hub. The image is rendered immediately and auto-saved to the Downloads folder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description: 'A detailed text description of the image to generate. Be specific about style, composition, lighting, colors, and content for the best results.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'play_youtube_video',
    description: "Search YouTube and play a video inside the app's built-in media player. The video opens in an embedded overlay without leaving the app. Use this when the user asks to play, watch, or listen to any video or song.",
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'The search query or video title to find on YouTube. Be specific for better results (e.g. "Dua Lipa Levitating official video", "lofi hip hop study music").',
        },
      },
      required: ['query'],
    },
  },
];
