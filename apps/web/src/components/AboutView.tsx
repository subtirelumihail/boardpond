import { useState } from 'react';
import { ArrowUpRight, Coffee, Info, RefreshCw } from 'lucide-react';
import { APP_VERSION } from '../plugins/host';
import { isTauri } from '../platform/env';

const REPO = 'subtirelumihail/boardpond';
const WEBSITE = 'https://boardpond.com';
const DONATE = 'https://buymeacoffee.com/mihailsubtirelu';

const LINKS = [
  { label: 'Website', href: WEBSITE },
  { label: "What's new", href: `https://github.com/${REPO}/releases` },
  { label: 'Source and plugins', href: `https://github.com/${REPO}` },
  { label: 'Report a problem', href: `https://github.com/${REPO}/issues/new` },
  { label: 'Privacy', href: `${WEBSITE}/privacy/` },
  { label: 'Terms', href: `${WEBSITE}/terms/` },
];

/** a > b for versions like 0.2.0 / 1.0.0-beta.1 (pre-releases are older than the release). */
function newer(a: string, b: string) {
  const parse = (v: string) => {
    const [main, pre] = v.replace(/^v/, '').split('-');
    return { nums: main.split('.').map((n) => Number(n) || 0), pre };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) if ((x.nums[i] ?? 0) !== (y.nums[i] ?? 0)) return (x.nums[i] ?? 0) > (y.nums[i] ?? 0);
  return !x.pre && !!y.pre;
}

type Check = { state: 'idle' | 'checking' } | { state: 'latest' } | { state: 'update'; version: string; url: string } | { state: 'error' };

export function AboutView() {
  const [check, setCheck] = useState<Check>({ state: 'idle' });

  // Only when asked: the app makes no network requests on its own.
  const checkForUpdates = async () => {
    setCheck({ state: 'checking' });
    try {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(String(res.status));
      const release = (await res.json()) as { tag_name: string; html_url: string };
      setCheck(newer(release.tag_name, APP_VERSION) ? { state: 'update', version: release.tag_name.replace(/^v/, ''), url: release.html_url } : { state: 'latest' });
    } catch {
      setCheck({ state: 'error' });
    }
  };

  return (
    <div className="page-inner">
      <header className="page-header" data-tauri-drag-region>
        <div className="page-title" data-tauri-drag-region>
          <span className="project-swatch lg plugin-swatch">
            <Info size={16} />
          </span>
          <h1>About</h1>
        </div>
      </header>
      <div className="plugins-scroll">
        <div className="settings-content about">
          <div className="about-hero">
            <img src="/icon.svg" alt="" width={72} height={72} />
            <div>
              <h2>Boardpond</h2>
              <div className="about-version">
                Version {APP_VERSION}
                {!isTauri && <span className="muted"> · web</span>}
              </div>
              <p className="about-tagline">A local-first project board with notes. Free to use, no account, and your data stays on your computer.</p>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-title">Updates</div>
            <div className="about-update">
              <button className="btn" onClick={() => void checkForUpdates()} disabled={check.state === 'checking'}>
                <RefreshCw size={14} className={check.state === 'checking' ? 'spin' : undefined} /> Check for updates
              </button>
              <span className="form-hint">
                {check.state === 'latest' && `You have the latest version (${APP_VERSION}).`}
                {check.state === 'error' && 'Could not reach GitHub. Try again later.'}
                {check.state === 'update' && (
                  <>
                    Version {check.version} is available.{' '}
                    <a href={check.url}>
                      Download it <ArrowUpRight size={12} />
                    </a>
                  </>
                )}
                {(check.state === 'idle' || check.state === 'checking') && 'Asks GitHub for the newest release. Nothing else is sent.'}
              </span>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-title">Developer</div>
            <p className="about-text">
              Made by <a href="https://github.com/subtirelumihail">Subtirelu Mihail</a>. Ideas and bug reports are welcome on GitHub.
            </p>
            <p className="about-text about-donate-text">Boardpond is free. If it helps you, you can support its development.</p>
            <a className="btn about-donate" href={DONATE}>
              <Coffee size={15} /> Buy me a coffee
            </a>
          </div>

          <div className="settings-section">
            <div className="settings-title">Links</div>
            <div className="about-links">
              {LINKS.map((l) => (
                <a key={l.label} href={l.href} className="about-link">
                  {l.label} <ArrowUpRight size={13} />
                </a>
              ))}
            </div>
          </div>

          <p className="about-footer muted">© {new Date().getFullYear()} Subtirelu Mihail</p>
        </div>
      </div>
    </div>
  );
}
