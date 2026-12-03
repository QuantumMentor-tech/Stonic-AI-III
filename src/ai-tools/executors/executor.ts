/**
 * ═══════════════════════════════════════════════════
 *  VISUAL TOOLS SKILL - EXECUTOR
 * ═══════════════════════════════════════════════════
 * 
 * Handles visual generation:
 * - Diagrams (Mermaid.js)
 * - Image Generation
 */

import { SkillExecutor, ToolExecutionContext, ToolExecutionResult } from '../types';
import { generateImage } from '../../lib/genai';

export const visualToolsExecutor: SkillExecutor = {
  execute: async (toolName: string, args: any, context: ToolExecutionContext): Promise<ToolExecutionResult> => {
    const { electronAPI, addLog, onVisualizingChanged, onImageGenerated, onDiagramGenerated, onYouTubePlay, apiKey } = context;

    switch (toolName) {
      // --------------------------------------------
      // GENERATE IMAGE
      // --------------------------------------------
      case 'generate_image':
        const { prompt } = args;
        addLog('tool', `Invoking Image Generation`, { prompt });

        if (onVisualizingChanged) onVisualizingChanged(true);
        
        try {
          const imageUrl = await generateImage(prompt, apiKey || '');
          
          if (imageUrl) {
            addLog('success', 'Image generated successfully');
            if (onImageGenerated) onImageGenerated(imageUrl);

            if (onVisualizingChanged) onVisualizingChanged(false);
            
            // Auto-save to Downloads
            await electronAPI.invoke('save-image', { 
              base64Data: imageUrl, 
              mimeType: 'image/png' 
            });
            return { success: true, result: 'Image generated and auto-saved to Downloads folder.' };
          }
          if (onVisualizingChanged) onVisualizingChanged(false);
          return { success: false, error: 'Image generation returned no data.' };
        } catch (err: any) {
          console.error('Image generation/save failed:', err);
          if (onVisualizingChanged) onVisualizingChanged(false);
          return { success: false, error: err.message };
        }

      // --------------------------------------------
      // GENERATE DIAGRAM
      // --------------------------------------------
      case 'generate_diagram': {
        const { mermaid_code, diagram_type, title } = args;

        if (!mermaid_code || typeof mermaid_code !== 'string') {
          return {
            success: false,
            error: 'mermaid_code is required and must be a string.',
            errorCode: 'INVALID_ARGS',
            errorCategory: 'permanent',
            retryable: false,
          };
        }

        addLog('tool', `Rendering ${diagram_type || 'diagram'} in Visual Hub`, { title });

        if (onDiagramGenerated) onDiagramGenerated(mermaid_code);

        return {
          success: true,
          result: `Diagram rendered in Visual Hub successfully.${title ? ` Title: "${title}".` : ''}`,
        };
      }

      // --------------------------------------------
      // PLAY YOUTUBE VIDEO
      // --------------------------------------------
      case 'play_youtube_video': {
        const { query } = args;
        addLog('tool', `Searching YouTube: ${query}`);

        try {
          const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
          const response = await electronAPI.invoke('http-fetch', { url: searchUrl });

          if (!response.success) {
            return {
              success: false,
              error: 'Failed to reach YouTube. Check internet connection.',
              errorCode: 'NETWORK_ERROR',
              errorCategory: 'transient',
              retryable: true,
            };
          }

          const matches = response.data.match(/\/watch\?v=([a-zA-Z0-9_-]{11})/);
          if (matches && matches[1]) {
            const videoId = matches[1];
            addLog('success', `Video found — launching player (ID: ${videoId})`);
            if (onYouTubePlay) onYouTubePlay(videoId);
            return {
              success: true,
              result: `Now playing in the built-in media player. Search: "${query}"`,
              videoId,
            };
          }

          return {
            success: false,
            error: `No video found for: "${query}". Try a more specific search term.`,
            errorCode: 'ELEMENT_NOT_FOUND',
            errorCategory: 'permanent',
            retryable: false,
            retrySuggestion: 'Use a more specific query, e.g. include the artist name or "official video".',
          };
        } catch (err: any) {
          addLog('error', `YouTube search failed: ${err.message}`);
          return {
            success: false,
            error: err.message,
            errorCode: 'UNKNOWN_ERROR',
            errorCategory: 'transient',
            retryable: true,
          };
        }
      }

      default:
        return { error: `Tool ${toolName} not handled by VisualToolsExecutor` };
    }
  }
};
