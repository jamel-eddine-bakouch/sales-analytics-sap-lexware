// Author credit shown on the loading screen, the side menu and the profile card.
// Required by the LICENSE (attribution clause): keep it visible in every copy or deployment.
// tests/unit/test_credit.py and tests/e2e check that it is present.
export const AUTHOR = {
  name: "Jamel Eddine Bakouch",
  initials: "JB",
  line: "Designed & built by",
  linkedin: "https://www.linkedin.com/in/jamell-eddine-bakouch/",
} as const;

const LinkedInMark = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4v11H3zm7 0h3.8v1.5h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1v5.45h-4v-4.83c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.91h-4z"/></svg>
);

export function BootCredit() {
  return <span className="bootcredit">{AUTHOR.line} <b>{AUTHOR.name}</b></span>;
}

export function RailSignature() {
  return (
    <a className="sig" href={AUTHOR.linkedin} target="_blank" rel="noopener noreferrer" aria-label={`${AUTHOR.line} ${AUTHOR.name}`}>
      <span>{AUTHOR.initials}</span>
      <em>{AUTHOR.line}<b>{AUTHOR.name}</b></em>
    </a>
  );
}

export function ProfileCard({ onClose }: { onClose: () => void }) {
  return (
    <div className="pcard" role="dialog" aria-label="About the author">
      <div className="pc-head"><i className="av big">{AUTHOR.initials}</i>
        <div><small>{AUTHOR.line}</small><b>{AUTHOR.name}</b></div></div>
      <a className="pc-li" href={AUTHOR.linkedin} target="_blank" rel="noopener noreferrer" onClick={onClose}><LinkedInMark />View LinkedIn profile</a>
    </div>
  );
}
