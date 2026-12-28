type BotanicalProps = {
  className?: string
}

/**
 * Hand-drawn HerSpace daisy with Petal Pink, Rose Pop & white petals,
 * Butter Glow center, and Sage Dream leaves.
 */
export function DaisySprig({ className = 'h-14 w-14' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M41 74 C39 60, 42 47, 40 31"
        stroke="#4A5D3E"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M40 58 C31 59, 22 54, 21 46 C29 45, 37 49, 40 58Z"
        fill="#A9B99A"
        stroke="#4A5D3E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M39 57 C33 54, 28 51, 24 48"
        stroke="#4A5D3E"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M41 51 C49 48, 56 42, 57 35 C49 36, 43 42, 41 51Z"
        fill="#C6D2B8"
        stroke="#4A5D3E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <g stroke="#713B50" strokeWidth="1.45" strokeLinejoin="round">
        <path
          d="M40 28 C33 19, 32 10, 40 9 C48 10, 46 20, 40 28Z"
          fill="#FFFFFF"
        />
        <path
          d="M42 29 C50 20, 60 20, 61 28 C61 35, 51 35, 42 29Z"
          fill="#F5DDE3"
        />
        <path
          d="M41 32 C50 37, 54 46, 47 49 C40 52, 36 42, 41 32Z"
          fill="#FFFFFF"
        />
        <path
          d="M38 31 C33 41, 24 46, 19 41 C15 36, 26 29, 38 31Z"
          fill="#D88E9D"
        />
        <path
          d="M38 28 C29 27, 20 22, 22 15 C24 9, 35 16, 38 28Z"
          fill="#FFF7F5"
        />
      </g>
      <circle
        cx="40"
        cy="29.5"
        r="5.6"
        fill="#F2D7A7"
        stroke="#713B50"
        strokeWidth="1.4"
      />
      <circle cx="38.4" cy="28.3" r="0.85" fill="#713B50" />
      <circle cx="41.8" cy="29.2" r="0.8" fill="#713B50" />
      <circle cx="39.6" cy="31.5" r="0.8" fill="#713B50" />
    </svg>
  )
}

/**
 * Hand-drawn HerSpace blossom with Petal Pink & white petals and Rose Pop center.
 */
export function WhiteBlossom({ className = 'h-7 w-7' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <g stroke="#713B50" strokeWidth="1.35" strokeLinejoin="round">
        <path
          d="M24 21 C19 13, 18 6, 24 6 C30 6, 29 14, 24 21Z"
          fill="#FFFFFF"
        />
        <path
          d="M26 22 C33 15, 41 15, 42 21 C43 26, 34 27, 26 22Z"
          fill="#F5DDE3"
        />
        <path
          d="M26 25 C35 28, 39 36, 33 39 C28 42, 24 33, 26 25Z"
          fill="#FFFFFF"
        />
        <path
          d="M23 26 C20 35, 13 41, 9 36 C5 32, 13 24, 23 26Z"
          fill="#D88E9D"
        />
        <path
          d="M22 23 C14 23, 6 19, 8 13 C10 8, 19 14, 22 23Z"
          fill="#FFF7F5"
        />
      </g>
      <circle
        cx="24"
        cy="23.5"
        r="4.5"
        fill="#F2D7A7"
        stroke="#713B50"
        strokeWidth="1.3"
      />
      <circle cx="22.8" cy="22.8" r="0.75" fill="#713B50" />
      <circle cx="25.3" cy="23.9" r="0.75" fill="#713B50" />
    </svg>
  )
}

/**
 * Slender hand-drawn Sage Dream leaf sprig with Rose Pop bud.
 */
export function LeafSprig({ className = 'h-9 w-9' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M11 40 C19 30, 26 20, 35 9"
        stroke="#4A5D3E"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M18 32 C10 29, 8 21, 13 16 C19 18, 21 25, 18 32Z"
        fill="#A9B99A"
        stroke="#4A5D3E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M24 24 C29 27, 37 25, 40 19 C34 15, 27 17, 24 24Z"
        fill="#E0E7D6"
        stroke="#4A5D3E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M30 16 C25 11, 25 6, 30 5 C35 7, 34 13, 30 16Z"
        fill="#D88E9D"
        stroke="#713B50"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Soft curving botanical branch with tiny Butter Glow star for hero card corners.
 */
export function BotanicalCorner({ className = 'h-24 w-28' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 130 110"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M124 8 C96 16, 72 34, 48 64 C37 78, 24 90, 8 98"
        stroke="#829671"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M95 21 C82 14, 71 14, 65 22 C75 28, 86 28, 95 21Z"
        fill="#C6D2B8"
        stroke="#4A5D3E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M78 33 C82 47, 79 58, 70 63 C64 52, 67 40, 78 33Z"
        fill="#A9B99A"
        stroke="#4A5D3E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M55 56 C41 51, 31 53, 27 61 C38 66, 48 65, 55 56Z"
        fill="#E0E7D6"
        stroke="#4A5D3E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M46 66 C41 75, 43 84, 51 85 C56 79, 54 70, 46 66Z"
        fill="#D88E9D"
        stroke="#713B50"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle
        cx="99"
        cy="39"
        r="5.8"
        fill="#FFFFFF"
        stroke="#713B50"
        strokeWidth="1.2"
      />
      <circle cx="99" cy="39" r="2.2" fill="#F2D7A7" />
      <circle cx="24" cy="84" r="3.2" fill="#F5DDE3" stroke="#713B50" strokeWidth="1" />
      {/* Tiny delicate sparkle accent */}
      <path
        d="M114 55 L115.6 59.4 L120 61 L115.6 62.6 L114 67 L112.4 62.6 L108 61 L112.4 59.4 Z"
        fill="#F2D7A7"
        stroke="#713B50"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Playful trio of hand-drawn flowers for empty states and journal highlights.
 */
export function FloralCluster({ className = 'h-20 w-24' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 112 88"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M56 80 C55 62, 57 48, 56 34"
        stroke="#4A5D3E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M52 80 C44 65, 36 56, 29 44"
        stroke="#4A5D3E"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M60 80 C68 67, 77 56, 85 45"
        stroke="#4A5D3E"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M54 67 C42 70, 31 65, 29 56 C41 55, 50 59, 54 67Z"
        fill="#A9B99A"
        stroke="#4A5D3E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M59 64 C70 66, 81 61, 83 53 C72 52, 63 56, 59 64Z"
        fill="#C6D2B8"
        stroke="#4A5D3E"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <g transform="translate(27,36)">
        <g stroke="#713B50" strokeWidth="1.2" strokeLinejoin="round">
          <ellipse cx="0" cy="-7" rx="4.5" ry="6" fill="#FFFFFF" />
          <ellipse
            cx="7"
            cy="-2"
            rx="4.5"
            ry="6"
            transform="rotate(68 7 -2)"
            fill="#F5DDE3"
          />
          <ellipse
            cx="4"
            cy="6"
            rx="4.5"
            ry="6"
            transform="rotate(140 4 6)"
            fill="#FFFFFF"
          />
          <ellipse
            cx="-4"
            cy="6"
            rx="4.5"
            ry="6"
            transform="rotate(-140 -4 6)"
            fill="#FFF7F5"
          />
          <ellipse
            cx="-7"
            cy="-2"
            rx="4.5"
            ry="6"
            transform="rotate(-68 -7 -2)"
            fill="#FFFFFF"
          />
        </g>
        <circle cx="0" cy="0" r="3.4" fill="#D88E9D" stroke="#713B50" strokeWidth="1.2" />
      </g>
      <path
        d="M86 30 C79 34, 78 44, 84 47 C91 45, 93 36, 86 30Z"
        fill="#D88E9D"
        stroke="#713B50"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <g transform="translate(56,28)">
        <g stroke="#713B50" strokeWidth="1.35" strokeLinejoin="round">
          <path d="M0 -3 C-6 -12, -5 -21, 1 -20 C6 -19, 6 -10, 0 -3Z" fill="#FFFFFF" />
          <path d="M2 -1 C11 -8, 19 -6, 19 0 C18 6, 10 6, 2 -1Z" fill="#F5DDE3" />
          <path d="M1 2 C9 9, 10 18, 4 19 C-2 20, -3 11, 1 2Z" fill="#D88E9D" />
          <path d="M-2 2 C-6 11, -15 15, -18 9 C-20 4, -12 -1, -2 2Z" fill="#FFFFFF" />
          <path d="M-2 -1 C-11 -2, -19 -8, -16 -14 C-13 -19, -5 -12, -2 -1Z" fill="#F5DDE3" />
        </g>
        <circle cx="0" cy="0" r="4.8" fill="#F2D7A7" stroke="#713B50" strokeWidth="1.3" />
        <circle cx="-1.3" cy="-0.8" r="0.8" fill="#713B50" />
        <circle cx="1.6" cy="0.4" r="0.75" fill="#713B50" />
        <circle cx="-0.4" cy="1.9" r="0.75" fill="#713B50" />
      </g>
    </svg>
  )
}

/**
 * Tiny hand-drawn star/sparkle doodle in Butter Glow & Rose Pop.
 */
export function SparkleDoodle({ className = 'h-6 w-6' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M14 4 L16.2 11.4 L23.5 13.5 L16.2 15.6 L14 23 L11.8 15.6 L4.5 13.5 L11.8 11.4 Z"
        fill="#F2D7A7"
        stroke="#713B50"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M25 19 L26 22 L29 23 L26 24 L25 27 L24 24 L21 23 L24 22 Z"
        fill="#D88E9D"
      />
    </svg>
  )
}

/**
 * Subtle scrapbook washi-tape strip for featured wellness journal cards.
 */
export function RibbonTape({
  className = 'h-4 w-20',
  tone = 'pink',
}: BotanicalProps & { tone?: 'pink' | 'sage' | 'butter' }) {
  const fillClass =
    tone === 'sage'
      ? 'bg-sage-200/75 border-sage-300/60'
      : tone === 'butter'
        ? 'bg-butter-glow/65 border-butter-glow/80'
        : 'bg-petal-pink/85 border-dusty-200/80'

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none inline-block rounded-[3px] border shadow-xs backdrop-blur-[1px] select-none ${fillClass} ${className}`}
    />
  )
}

/**
 * Delicate hand-drawn outline heart accent in Rose Pop.
 */
export function HeartDoodle({ className = 'h-4 w-4' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 20 C7.5 16.4, 3.5 13, 3.5 8.8 C3.5 6, 5.7 4, 8.3 4 C9.9 4, 11.2 4.8, 12 6 C12.8 4.8, 14.1 4, 15.7 4 C18.3 4, 20.5 6, 20.5 8.8 C20.5 13, 16.5 16.4, 12 20 Z"
        fill="#F5DDE3"
        stroke="#713B50"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Hand-drawn organic wavy horizontal rule in soft Petal Pink.
 */
export function WavyRule({ className = 'h-3 w-full' }: BotanicalProps) {
  return (
    <svg
      viewBox="0 0 320 12"
      preserveAspectRatio="none"
      fill="none"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      <path
        d="M2 6 C22 1, 42 11, 62 6 C82 1, 102 11, 122 6 C142 1, 162 11, 182 6 C202 1, 222 11, 242 6 C262 1, 282 11, 302 6 C310 4, 315 5, 318 6"
        stroke="#E4C4CD"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}
