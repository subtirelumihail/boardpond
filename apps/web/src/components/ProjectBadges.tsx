import type { ReactNode } from 'react';
import { Cloud, Link2 } from 'lucide-react';
import { usePlugins } from '../plugins/host';
import { openExternal } from '../platform/links';
import type { ProjectBadge } from '../plugins/api';

/** The GitHub mark (lucide no longer ships brand icons). */
function GitHubMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export const PLUGIN_ICONS: Record<ProjectBadge['icon'], (size: number) => ReactNode> = {
  github: (size) => <GitHubMark size={size} />,
  cloud: (size) => <Cloud size={size} />,
  link: (size) => <Link2 size={size} />,
};

/** Icons plugins put next to a project's name, e.g. "synced with GitHub". */
export function ProjectBadges({ projectId, size = 12 }: { projectId: string | undefined; size?: number }) {
  const badges = usePlugins((s) => s.badges);
  const mine = projectId ? badges.filter((b) => b.projectId === projectId) : [];
  if (!mine.length) return null;
  return (
    <span className="project-badges">
      {mine.map((b, i) => (
        <span key={`${b.pluginId}-${i}`} className="project-badge" title={b.title} aria-label={b.title} role="img">
          {(PLUGIN_ICONS[b.icon] ?? PLUGIN_ICONS.link)(size)}
        </span>
      ))}
    </span>
  );
}

/** Fields plugins add to a story's details (e.g. "GitHub  #12"), as rows of the story panel's property grid. */
export function PluginStoryFields({ storyId }: { storyId: string }) {
  const fields = usePlugins((s) => s.fields);
  const mine = fields.filter((f) => f.storyId === storyId);
  return (
    <>
      {mine.map((f, i) => (
        <span key={`${f.pluginId}-${i}`} style={{ display: 'contents' }}>
          <span className="prop-label">{f.label}</span>
          <span className="plugin-field">
            {f.icon && (PLUGIN_ICONS[f.icon] ?? PLUGIN_ICONS.link)(13)}
            {f.url ? (
              <a href={f.url} title={f.url} onClick={(e) => (e.preventDefault(), void openExternal(f.url!))}>
                {f.text || f.url}
              </a>
            ) : (
              <span>{f.text}</span>
            )}
          </span>
        </span>
      ))}
    </>
  );
}
