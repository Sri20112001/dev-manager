import React from "react";

export function AppLogo({ className = "w-6 h-6", ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      width="100%"
      height="100%"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <defs>
        {/* Background Dark Gradient */}
        <linearGradient
          id="bg-grad-detail"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="100%"
        >
          <stop offset="0%" stopColor="#181825" />
          <stop offset="50%" stopColor="#11111b" />
          <stop offset="100%" stopColor="#09090e" />
        </linearGradient>

        {/* Vivid Play Button Gradient */}
        <linearGradient id="play-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="50%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#4f46e5" />
        </linearGradient>

        {/* Server Status Emerald Gradient */}
        <linearGradient
          id="emerald-pulse"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
        >
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>

        {/* Responsive Tech Grid Pattern */}
        <pattern
          id="grid"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 8 0 L 0 0 0 8"
            fill="none"
            stroke="#27273a"
            strokeWidth="0.5"
          />
        </pattern>

        {/* Responsive Scanlines Effect */}
        <pattern
          id="scanlines"
          width="64"
          height="2"
          patternUnits="userSpaceOnUse"
        >
          <line
            x1="0"
            y1="0"
            x2="64"
            y2="0"
            stroke="#000000"
            strokeWidth="0.4"
            opacity="0.25"
          />
        </pattern>

        {/* Glowing Ambient Light */}
        <filter id="neon-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
      </defs>

      {/* Main Base Card */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="url(#bg-grad-detail)"
        stroke="#313244"
        strokeWidth="1.5"
      />

      {/* Internal Grid & Scanlines */}
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="15"
        fill="url(#grid)"
        opacity="0.6"
      />
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="15"
        fill="url(#scanlines)"
      />

      {/* Glass Top Rim Reflection */}
      <path
        d="M 4 18 C 4 10 10 4 18 4 L 46 4 C 54 4 60 10 60 18"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        opacity="0.12"
      />

      {/* Window Header Line */}
      <line
        x1="2"
        y1="16"
        x2="62"
        y2="16"
        stroke="#2a2b3d"
        strokeWidth="1.5"
      />

      {/* Window Controls (Mac / Terminal style) */}
      <circle cx="10" cy="9.5" r="2" fill="#f87171" opacity="0.9" />
      <circle cx="16" cy="9.5" r="2" fill="#fbbf24" opacity="0.9" />
      <circle cx="22" cy="9.5" r="2" fill="#34d399" opacity="0.9" />

      {/* Header Path / Breadcrumb Indicator */}
      <rect x="30" y="7.5" width="24" height="4" rx="2" fill="#2a2b3d" />

      {/* Command Prompt '>' Icon */}
      <path
        d="M 10 24 L 14 27 L 10 30"
        fill="none"
        stroke="#a6adc8"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="17"
        y="29"
        width="5"
        height="1.5"
        fill="#a6adc8"
        opacity="0.8"
      />

      {/* Centerpiece: Glowing Play Button */}
      {/* <path
        d="M 22 34.5 C 22 33.3 23.3 32.5 24.3 33.1 L 35.7 39.6 C 36.7 40.2 36.7 41.8 35.7 42.4 L 24.3 48.9 C 23.3 49.5 22 48.7 22 47.5 Z"
        fill="url(#play-grad)"
        filter="url(#neon-glow)"
      /> */}

      {/* Server Pulse Wave / Dynamic Port Activity */}
      {/* <path
        d="M 38 46 L 43 46 L 46 36 L 49 48 L 52 46 L 56 46"
        fill="none"
        stroke="url(#emerald-pulse)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#neon-glow)"
      /> */}

      {/* Active Port Nodes */}
      <circle cx="46" cy="36" r="1.5" fill="#a6e3a1" />
      <circle cx="49" cy="48" r="1.5" fill="#a6e3a1" />
    </svg>
  );
}