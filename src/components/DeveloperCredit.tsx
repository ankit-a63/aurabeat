import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';

const PORTFOLIO_URL = (
  import.meta.env.VITE_PORTFOLIO_URL || 'https://ankixportfolio.vercel.app/'
).trim();

interface DeveloperCreditProps {
  compact?: boolean;
  className?: string;
}

export const DeveloperCredit: React.FC<DeveloperCreditProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-white/40 ${className}`}
    >
      <span>
        Developed by <strong className="font-semibold text-white/75">Ankit Singh</strong>
      </span>
      <span aria-hidden="true">·</span>
      {PORTFOLIO_URL ? (
        <a
          href={PORTFOLIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-[#c8ff00] underline underline-offset-4 transition hover:text-white"
        >
          <span>Portfolio</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      ) : (
        <Link
          to="/about#developer"
          className="inline-flex items-center gap-1 font-medium text-[#c8ff00] underline underline-offset-4 transition hover:text-white"
        >
          <span>Portfolio</span>
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      )}
      {!compact && (
        <>
          <span aria-hidden="true">·</span>
          <Link to="/about" className="underline underline-offset-4 hover:text-white/70">
            Privacy &amp; Terms
          </Link>
        </>
      )}
    </div>
  );
};
