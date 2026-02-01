
import React from 'react';

const Logo: React.FC<{ className?: string }> = ({ className = "w-10 h-10" }) => {
  return (
    <svg 
      viewBox="0 0 120 120" 
      className={className} 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="mainArrowGradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="33%" stopColor="#FACC15" />
          <stop offset="66%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id="headGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="warnGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#BE123C" />
        </linearGradient>
        <linearGradient id="ideaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#1E40AF" />
        </linearGradient>
        <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Main Outer Arrow Ring */}
      <path 
        d="M30 95 A 50 50 0 1 1 105 40" 
        stroke="url(#mainArrowGradient)" 
        strokeWidth="7" 
        strokeLinecap="round" 
        fill="transparent"
      />
      <path 
        d="M102 42 L 114 38 L 100 28 Z" 
        fill="#38BDF8" 
      />

      {/* Head Silhouette */}
      <path 
        d="M55 105 C 45 105 35 100 35 90 L 35 85 C 25 80 22 70 22 60 C 22 35 42 15 65 15 C 88 15 108 35 108 60 C 108 78 100 85 92 92 L 75 105 Z" 
        fill="url(#headGradient)"
      />

      {/* Warning Side (Left Brain) */}
      <path 
        d="M65 25 C 50 25 35 40 35 60 C 35 80 50 95 65 105 L 65 25 Z" 
        fill="url(#warnGradient)"
        stroke="#ffffff44"
        strokeWidth="1.5"
      />
      {/* Warning Icon */}
      <path 
        d="M45 42 L 58 65 L 32 65 Z" 
        fill="#FDE68A" 
        stroke="#F59E0B"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <text x="43" y="62" fill="#92400E" fontSize="14" fontWeight="bold" fontFamily="sans-serif">!</text>

      {/* Insight Side (Right Brain) */}
      <path 
        d="M65 25 C 80 25 95 40 95 60 C 95 80 80 95 65 105 L 65 25 Z" 
        fill="url(#ideaGradient)"
        stroke="#ffffff44"
        strokeWidth="1.5"
      />
      {/* Lightbulb Icon */}
      <g filter="url(#glow)">
        <circle cx="78" cy="52" r="8" fill="#FDE68A" />
        <rect x="75" y="58" width="6" height="5" rx="1" fill="#FDE68A" />
        <path d="M74 62 L 82 62" stroke="#F59E0B" strokeWidth="1" />
      </g>

      {/* Separation Line */}
      <path 
        d="M65 25 L 65 105" 
        stroke="white" 
        strokeWidth="2.5" 
        strokeOpacity="0.6" 
        strokeLinecap="round"
      />
    </svg>
  );
};

export default Logo;
