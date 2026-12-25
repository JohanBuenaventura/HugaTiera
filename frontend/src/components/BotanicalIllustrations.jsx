/* ==========================================================================
   Botanical Flat Vector Illustrations (GreenScape Aesthetic)
   ========================================================================== */

export function WelcomeBotanicalScene({ className = '' }) {
  return (
    <svg
      className={`botanical-svg botanical-float ${className}`}
      viewBox="0 0 440 340"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Soft backdrop trapezoid / garden frame */}
      <path d="M52 74L322 44V222H52V74Z" fill="#FAF9F5" opacity="0.92" />
      <circle className="botanical-drift-1" cx="96" cy="52" r="5" stroke="#303A30" strokeWidth="1.5" opacity="0.55" />
      <circle className="botanical-drift-2" cx="294" cy="40" r="6" stroke="#303A30" strokeWidth="1.5" opacity="0.5" />
      <circle className="botanical-pulse" cx="268" cy="112" r="3" fill="#263D2E" opacity="0.65" />
      <circle className="botanical-drift-1" cx="384" cy="96" r="4" fill="#D8A16F" opacity="0.85" />
      <circle className="botanical-drift-2" cx="222" cy="56" r="3.5" fill="#A5B994" />

      {/* Left semicircle planter */}
      <path d="M48 222C48 271.706 88.2944 312 138 312C187.706 312 228 271.706 228 222H48Z" fill="#2B3040" />
      <path d="M90 222C90 248.51 111.49 270 138 270C164.51 270 186 248.51 186 222H90Z" fill="#A5B994" />

      {/* Botanical stems & circular leaves (gently swaying in the breeze) */}
      <g className="botanical-sway">
        <path d="M138 222V88" stroke="#263D2E" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="138" cy="78" r="24" fill="#A5B994" />
        <circle cx="138" cy="78" r="10" fill="#B5BE9A" />

        <path d="M138 158C138 158 104 148 92 128" stroke="#263D2E" strokeWidth="2" strokeLinecap="round" />
        <circle cx="88" cy="122" r="17" fill="#A5B994" />
        <path d="M138 186C138 186 112 178 102 162" stroke="#263D2E" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="100" cy="160" r="10" fill="#B5BE9A" />

        <path d="M138 140C138 140 174 132 190 112" stroke="#263D2E" strokeWidth="2" strokeLinecap="round" />
        <circle cx="196" cy="108" r="16" fill="#A5B994" />
        <path d="M138 192C138 192 168 186 180 170" stroke="#263D2E" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="184" cy="166" r="11" fill="#D8A16F" opacity="0.75" />
      </g>

      {/* Right semicircle & friendly sitting character */}
      <path d="M232 222C232 268.392 269.608 306 316 306C362.392 306 400 268.392 400 222H232Z" fill="#304936" />
      <path d="M236 222C264 206 304 202 332 222H236Z" fill="#E9E2CE" opacity="0.22" />

      {/* Sitting person holding a young plant (gently bobbing) */}
      <g className="botanical-bob" transform="translate(278, 92)">
        {/* Hair & head */}
        <circle cx="44" cy="24" r="15" fill="#263D2E" />
        <circle cx="44" cy="8" r="7" fill="#263D2E" />
        <circle cx="41" cy="26" r="10" fill="#F2D2B6" />
        {/* Torso */}
        <path d="M28 42C28 36 56 36 58 44L62 84H26L28 42Z" fill="#D8A16F" />
        {/* Legs */}
        <path d="M28 82L12 118L22 122L38 92L54 128L66 124L56 82H28Z" fill="#2B3040" />
        {/* Shoes */}
        <ellipse cx="14" cy="122" rx="8" ry="4.5" fill="#FAF9F5" />
        <ellipse cx="62" cy="128" rx="8" ry="4.5" fill="#FAF9F5" />
        {/* Arm & small sprout */}
        <path d="M32 48L14 66L28 72" stroke="#F2D2B6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <g className="botanical-sprout-wave">
          <path d="M14 64V44" stroke="#263D2E" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="9" cy="46" rx="7" ry="4" transform="rotate(-25 9 46)" fill="#A5B994" />
          <ellipse cx="19" cy="46" rx="7" ry="4" transform="rotate(25 19 46)" fill="#B5BE9A" />
        </g>
      </g>

      {/* Cartoony fluttering butterfly */}
      <g className="botanical-butterfly" transform="translate(226, 74)">
        <ellipse cx="-6" cy="0" rx="6" ry="4" transform="rotate(-20 -6 0)" fill="#D8A16F" />
        <ellipse cx="6" cy="0" rx="6" ry="4" transform="rotate(20 6 0)" fill="#E9E2CE" stroke="#263D2E" strokeWidth="1" />
        <line x1="0" y1="-4" x2="0" y2="5" stroke="#263D2E" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  )
}

export function PottedPlantIllustration({ variant = 'monstera', className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 180 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Organic soft background circle */}
      <circle cx="90" cy="92" r="68" fill="#E9E2CE" opacity="0.65" />
      {variant === 'orange' ? (
        <>
          <circle cx="122" cy="52" r="22" fill="#D8A16F" opacity="0.35" />
          {/* Tall snake-plant / palm leaves */}
          <path d="M90 118C74 86 68 54 78 32C90 52 94 84 90 118Z" fill="#263D2E" />
          <path d="M92 118C106 82 116 54 106 30C92 52 88 86 92 118Z" fill="#304936" />
          <path d="M84 118C62 94 50 74 56 54C70 72 78 94 84 118Z" fill="#A5B994" />
          <path d="M98 118C118 96 130 76 126 56C110 72 102 94 98 118Z" fill="#B5BE9A" />
        </>
      ) : (
        <>
          <circle cx="56" cy="56" r="18" fill="#A5B994" opacity="0.45" />
          {/* Lush broadleaf plant */}
          <path d="M90 120V56" stroke="#263D2E" strokeWidth="3" strokeLinecap="round" />
          <path d="M90 88C68 82 54 66 58 48C76 52 88 68 90 88Z" fill="#263D2E" />
          <path d="M90 78C114 70 126 54 122 38C104 42 92 58 90 78Z" fill="#304936" />
          <path d="M90 102C68 102 52 94 48 80C66 78 80 86 90 102Z" fill="#A5B994" />
          <path d="M90 104C112 104 126 94 130 80C112 78 98 86 90 104Z" fill="#B5BE9A" />
          <ellipse cx="90" cy="44" rx="14" ry="20" fill="#A5B994" />
        </>
      )}
      {/* Clean ceramic pot */}
      <path d="M62 116H118L110 152C109 156 105 158 101 158H79C75 158 71 156 70 152L62 116Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2" />
      <rect x="58" y="110" width="64" height="10" rx="5" fill="#D8A16F" />
    </svg>
  )
}

export function GardenPlanningIllustration({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 220 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path d="M36 96C36 58 74 28 118 32C162 36 190 66 184 102C178 134 138 144 96 142C56 140 36 122 36 96Z" fill="#E9E2CE" opacity="0.7" />
      {/* Sun / spark orb */}
      <circle className="botanical-pulse" cx="156" cy="48" r="16" fill="#D8A16F" opacity="0.85" />
      <circle className="botanical-spin-slow" cx="156" cy="48" r="24" stroke="#D8A16F" strokeWidth="1.5" strokeDasharray="4 4" />
      {/* Stylized botanical hills */}
      <path d="M46 122C66 94 98 92 122 122H46Z" fill="#A5B994" />
      <path d="M98 122C122 86 158 86 180 122H98Z" fill="#263D2E" />
      {/* Sprout */}
      <path d="M110 112V68" stroke="#263D2E" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M110 82C92 80 84 68 88 56C100 58 108 68 110 82Z" fill="#304936" />
      <path d="M110 74C126 70 136 58 132 48C118 50 112 60 110 74Z" fill="#B5BE9A" />
      {/* Watering droplets */}
      <circle cx="72" cy="54" r="4" fill="#A5B994" />
      <circle cx="64" cy="68" r="3" fill="#263D2E" opacity="0.4" />
    </svg>
  )
}

export function GardenerCareIllustration({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 220 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="110" cy="84" r="64" fill="#EDF2E8" />
      {/* Leaves backdrop */}
      <path d="M58 124C48 92 56 64 78 52C82 78 74 106 58 124Z" fill="#A5B994" />
      <path d="M164 124C174 92 166 64 144 52C140 78 148 106 164 124Z" fill="#B5BE9A" />
      {/* Stylized Gardener */}
      <circle cx="110" cy="48" r="14" fill="#F2D2B6" />
      {/* Straw sun hat */}
      <path d="M88 46H132C126 32 94 32 88 46Z" fill="#D8A16F" />
      <ellipse cx="110" cy="46" rx="28" ry="5" fill="#D8A16F" />
      {/* Apron & shirt */}
      <path d="M86 68C86 60 134 60 134 68L138 118H82L86 68Z" fill="#263D2E" />
      <rect x="94" y="74" width="32" height="44" rx="6" fill="#E9E2CE" />
      {/* Small pot in hands */}
      <rect x="98" y="88" width="24" height="18" rx="4" fill="#D8A16F" />
      <path d="M110 88V74" stroke="#263D2E" strokeWidth="2" />
      <circle cx="104" cy="74" r="5" fill="#A5B994" />
      <circle cx="116" cy="74" r="5" fill="#304936" />
    </svg>
  )
}

export function EmptyGardenIllustration({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 140 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <ellipse cx="70" cy="96" rx="46" ry="12" fill="#E9E2CE" />
      <path d="M52 68H88L83 96C82.5 98 80.5 100 78 100H62C59.5 100 57.5 98 57 96L52 68Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2" />
      <rect x="49" y="62" width="42" height="8" rx="4" fill="#D8A16F" />
      <path d="M70 62V34" stroke="#263D2E" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M70 46C56 44 48 34 52 24C62 26 68 34 70 46Z" fill="#A5B994" />
      <path d="M70 40C84 38 92 28 88 18C78 20 72 28 70 40Z" fill="#304936" />
      <circle cx="40" cy="34" r="4" fill="#B5BE9A" opacity="0.7" />
      <circle cx="102" cy="28" r="3" fill="#D8A16F" opacity="0.8" />
    </svg>
  )
}

export function BotanicalCornerAccent({ className = '' }) {
  return (
    <svg
      className={`botanical-corner-accent ${className}`}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="96" cy="24" r="48" fill="currentColor" opacity="0.12" />
      <path d="M110 10C88 18 76 34 74 56C94 52 108 36 110 10Z" fill="currentColor" opacity="0.2" />
      <path d="M84 4C66 16 58 30 60 48C74 42 84 26 84 4Z" fill="currentColor" opacity="0.14" />
    </svg>
  )
}

export function WateringGardenScene({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 280 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Warm cream organic backdrop */}
      <circle cx="142" cy="116" r="88" fill="#E9E2CE" opacity="0.7" />
      <circle className="botanical-pulse" cx="222" cy="48" r="18" fill="#D8A16F" opacity="0.85" />

      {/* Ground hill */}
      <path d="M44 176C64 146 112 142 150 176H44Z" fill="#A5B994" />
      <path d="M112 176C144 144 198 144 234 176H112Z" fill="#304936" />

      {/* Potted tropical plant */}
      <path d="M138 148H188L182 184C181 188 178 190 174 190H152C148 190 145 188 144 184L138 148Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2.2" />
      <rect x="134" y="140" width="58" height="10" rx="5" fill="#D8A16F" />
      <g className="botanical-sway-plant">
        <path d="M163 140V84" stroke="#263D2E" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M163 114C142 108 130 94 134 78C150 82 160 96 163 114Z" fill="#263D2E" />
        <path d="M163 106C186 98 196 84 192 68C176 72 166 86 163 106Z" fill="#304936" />
        <ellipse cx="163" cy="74" rx="12" ry="18" fill="#A5B994" />
      </g>

      {/* Tilted cartoony watering can */}
      <g className="botanical-can-tilt">
        <rect x="44" y="54" width="46" height="36" rx="10" fill="#D8A16F" stroke="#263D2E" strokeWidth="2" />
        <path d="M44 64C30 64 30 84 44 84" stroke="#263D2E" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M90 74L116 86L112 94L88 84Z" fill="#D8A16F" stroke="#263D2E" strokeWidth="2" />
      </g>

      {/* Animated falling water droplets */}
      <circle className="botanical-drop-1" cx="122" cy="96" r="3.5" fill="#5B9669" />
      <circle className="botanical-drop-2" cx="132" cy="104" r="3" fill="#A5B994" />
      <circle className="botanical-drop-3" cx="126" cy="112" r="3.5" fill="#5B9669" />
    </svg>
  )
}

export function LoginBotanicalScene({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 360 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Warm cream garden arch backdrop */}
      <circle cx="180" cy="128" r="100" fill="#E4EDE0" />
      <path d="M98 206V116C98 70.7127 134.713 34 180 34C225.287 34 262 70.7127 262 116V206H98Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2.5" />

      {/* Swaying vines on the garden archway */}
      <g className="botanical-sway-arch">
        <path d="M104 94C116 84 128 88 134 100" stroke="#304936" strokeWidth="2" strokeLinecap="round" />
        <circle cx="116" cy="84" r="9" fill="#A5B994" />
        <circle cx="132" cy="96" r="7" fill="#5B9669" />
        <path d="M256 94C244 84 232 88 226 100" stroke="#304936" strokeWidth="2" strokeLinecap="round" />
        <circle cx="244" cy="84" r="9" fill="#A5B994" />
        <circle cx="228" cy="96" r="7" fill="#D8A16F" />
      </g>

      {/* Swinging open garden door / welcome portal */}
      <g className="botanical-gate-swing">
        <rect x="136" y="88" width="88" height="118" rx="44" fill="#304936" />
        <circle cx="206" cy="148" r="5" fill="#D8A16F" />
        <path d="M158 148H188" stroke="#A5B994" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 4" />
      </g>

      {/* Floating welcome key badge */}
      <g className="botanical-key-float">
        <rect x="234" y="54" width="64" height="34" rx="17" fill="#D8A16F" stroke="#263D2E" strokeWidth="2" />
        <circle cx="252" cy="71" r="6" stroke="#263D2E" strokeWidth="2.2" fill="#FAF9F5" />
        <path d="M258 71H282M276 71V77M282 71V76" stroke="#263D2E" strokeWidth="2.2" strokeLinecap="round" />
      </g>

      {/* Friendly waving character welcoming you back */}
      <g transform="translate(56, 108)">
        <g className="botanical-welcome-wave">
          <circle cx="32" cy="20" r="13" fill="#263D2E" />
          <circle cx="34" cy="22" r="9" fill="#F2D2B6" />
          <path d="M18 36C18 30 46 30 48 38L50 74H16L18 36Z" fill="#5B9669" />
          <path d="M20 74V98M42 74V98" stroke="#2B3040" strokeWidth="8" strokeLinecap="round" />
          {/* Waving arm */}
          <path className="botanical-arm-wave" d="M46 42L66 24" stroke="#F2D2B6" strokeWidth="6" strokeLinecap="round" />
        </g>
      </g>

      {/* Ground */}
      <path d="M40 206H320" stroke="#263D2E" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

export function RegisterBotanicalScene({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 360 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="180" cy="126" r="102" fill="#E4EDE0" />

      {/* Floating account-creation checklist card */}
      <g className="botanical-card-float">
        <rect x="190" y="42" width="124" height="86" rx="16" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2" />
        <rect x="206" y="58" width="52" height="7" rx="3.5" fill="#A5B994" />
        <rect x="206" y="72" width="84" height="6" rx="3" fill="#D2DEC8" />
        <rect x="206" y="88" width="70" height="6" rx="3" fill="#D2DEC8" />
        <rect x="206" y="104" width="60" height="6" rx="3" fill="#D2DEC8" />
        {/* Animated green checkmark */}
        <circle className="botanical-check-pop" cx="294" cy="64" r="11" fill="#304936" />
        <path className="botanical-check-pop" d="M289 64L293 68L300 60" stroke="#FAF9F5" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Terracotta / beige pot where a new garden account sprouts */}
      <path d="M126 154H186L179 202C178 206 175 208 171 208H141C137 208 134 206 133 202L126 154Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2.2" />
      <rect x="120" y="146" width="72" height="11" rx="5.5" fill="#D8A16F" stroke="#263D2E" strokeWidth="1.8" />

      {/* Growing sprout animation */}
      <g className="botanical-sprout-grow">
        <path d="M156 146V82" stroke="#263D2E" strokeWidth="3" strokeLinecap="round" />
        <path d="M156 116C134 110 124 94 128 78C144 82 154 96 156 116Z" fill="#304936" />
        <path d="M156 106C178 100 188 84 184 68C168 72 158 86 156 106Z" fill="#A5B994" />
        <circle cx="156" cy="72" r="10" fill="#5B9669" />
      </g>

      {/* Gardener planting & nurturing the new sprout */}
      <g transform="translate(46, 104)">
        <g className="botanical-bob-register">
          <circle cx="34" cy="20" r="13" fill="#F2D2B6" />
          <path d="M18 18H50C46 6 22 6 18 18Z" fill="#D8A16F" />
          <ellipse cx="34" cy="18" rx="22" ry="4" fill="#D8A16F" />
          <path d="M18 36C18 30 48 30 50 38L52 80H16L18 36Z" fill="#263D2E" />
          <path d="M20 80V104M44 80V104" stroke="#2B3040" strokeWidth="8" strokeLinecap="round" />
          <path d="M48 46L74 58" stroke="#F2D2B6" strokeWidth="6" strokeLinecap="round" />
        </g>
      </g>

      {/* Celebratory sparkles */}
      <circle className="botanical-drift-1" cx="98" cy="64" r="4.5" fill="#D8A16F" />
      <circle className="botanical-drift-2" cx="154" cy="46" r="4" fill="#5B9669" />
      <circle className="botanical-pulse" cx="292" cy="154" r="5" fill="#A5B994" />
      <path d="M36 208H324" stroke="#263D2E" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

export function LogoutBotanicalScene({ className = '' }) {
  return (
    <svg
      className={`botanical-svg ${className}`}
      viewBox="0 0 320 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Warm twilight garden backdrop */}
      <circle cx="160" cy="102" r="84" fill="#F9EFE4" />
      <circle className="botanical-pulse" cx="236" cy="54" r="16" fill="#D8A16F" opacity="0.88" />
      <circle className="botanical-drift-1" cx="84" cy="52" r="4" fill="#A5B994" />
      <circle className="botanical-drift-2" cx="256" cy="96" r="3.5" fill="#5B9669" />

      {/* Resting potted plant */}
      <path d="M188 134H232L226 168C225.5 171 223 173 220 173H200C197 173 194.5 171 194 168L188 134Z" fill="#FAF9F5" stroke="#263D2E" strokeWidth="2" />
      <rect x="184" y="128" width="52" height="9" rx="4.5" fill="#D8A16F" stroke="#263D2E" strokeWidth="1.6" />
      <g className="botanical-sway-plant" style={{ transformOrigin: '210px 128px' }}>
        <path d="M210 128V84" stroke="#263D2E" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M210 108C194 104 186 92 188 80C200 84 208 94 210 108Z" fill="#304936" />
        <path d="M210 102C226 96 234 84 232 72C220 76 212 86 210 102Z" fill="#A5B994" />
      </g>

      {/* Friendly gardener waving goodbye */}
      <g transform="translate(76, 76)">
        <g className="botanical-welcome-wave">
          <circle cx="32" cy="20" r="13" fill="#263D2E" />
          <circle cx="34" cy="22" r="9" fill="#F2D2B6" />
          <path d="M18 36C18 30 46 30 48 38L50 74H16L18 36Z" fill="#304936" />
          <path d="M20 74V96M42 74V96" stroke="#2B3040" strokeWidth="8" strokeLinecap="round" />
          {/* Waving goodbye arm */}
          <path className="botanical-arm-wave" d="M46 42L66 22" stroke="#F2D2B6" strokeWidth="6" strokeLinecap="round" />
        </g>
      </g>

      {/* Ground */}
      <path d="M48 173H272" stroke="#263D2E" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function BougainvilleaBranch({ className = '' }) {
  return (
    <svg
      className={`bougainvillea-branch-svg ${className}`}
      viewBox="0 0 420 340"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Olive shadow silhouette on whitewash wall */}
      <g opacity="0.1" fill="#364418" transform="translate(-14, 16)">
        <circle cx="290" cy="65" r="42" />
        <circle cx="220" cy="115" r="36" />
        <circle cx="345" cy="145" r="46" />
        <circle cx="275" cy="205" r="38" />
        <circle cx="365" cy="245" r="40" />
      </g>

      {/* Olive stems & leaves */}
      <path d="M415 10C340 42 268 78 196 142" stroke="#4D5D27" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M356 42C332 102 315 162 286 238" stroke="#4D5D27" strokeWidth="3" strokeLinecap="round" />
      <path d="M276 82C236 62 198 62 168 76" stroke="#5A6C2E" strokeWidth="2.4" strokeLinecap="round" />

      <path d="M250 96C232 82 214 84 206 98C222 106 238 106 250 96Z" fill="#5F7132" />
      <path d="M312 132C296 146 296 164 310 174C322 160 322 144 312 132Z" fill="#4D5D27" />
      <path d="M358 102C376 88 394 92 400 108C384 116 368 114 358 102Z" fill="#5F7132" />
      <path d="M222 138C202 134 188 144 188 160C206 162 218 152 222 138Z" fill="#6F823D" />

      {/* Bougainvillea bract clusters */}
      <g>
        <path d="M286 38C268 20 246 26 248 48C266 56 282 52 286 38Z" fill="#C82D84" />
        <path d="M294 42C312 22 332 32 326 52C310 60 296 54 294 42Z" fill="#DE4298" />
        <path d="M290 50C274 66 284 86 304 80C310 66 302 52 290 50Z" fill="#B62374" />
        <circle cx="290" cy="48" r="3.2" fill="#FFFDF8" />
      </g>

      <g>
        <path d="M204 84C186 68 166 76 170 96C188 104 202 98 204 84Z" fill="#DE4298" />
        <path d="M210 88C228 72 246 82 238 102C222 108 210 100 210 88Z" fill="#C82D84" />
        <path d="M204 98C188 112 196 132 216 126C222 112 216 100 204 98Z" fill="#E85AA9" />
        <circle cx="206" cy="94" r="3" fill="#FFFDF8" />
      </g>

      <g>
        <path d="M342 122C322 104 300 112 304 134C322 144 338 136 342 122Z" fill="#DE4298" />
        <path d="M350 128C370 110 392 120 384 144C366 152 352 142 350 128Z" fill="#C82D84" />
        <path d="M344 138C326 156 336 178 358 172C366 156 358 140 344 138Z" fill="#B62374" />
        <circle cx="346" cy="134" r="3.4" fill="#FFFDF8" />
      </g>

      <g>
        <path d="M276 184C258 168 238 176 242 196C258 204 274 198 276 184Z" fill="#E85AA9" />
        <path d="M284 188C302 172 320 182 314 202C298 208 286 200 284 188Z" fill="#C82D84" />
        <path d="M278 198C262 212 270 232 290 226C296 212 290 200 278 198Z" fill="#DE4298" />
        <circle cx="280" cy="194" r="3" fill="#FFFDF8" />
      </g>

      <g>
        <path d="M366 218C346 200 324 210 328 232C346 240 362 232 366 218Z" fill="#C82D84" />
        <path d="M374 224C394 206 414 218 406 240C388 248 376 238 374 224Z" fill="#DE4298" />
        <path d="M368 234C350 250 360 272 382 264C388 250 382 236 368 234Z" fill="#B62374" />
        <circle cx="370" cy="230" r="3.2" fill="#FFFDF8" />
      </g>

      {/* Loose falling bougainvillea petals */}
      <path d="M148 196C136 188 124 194 128 206C140 210 148 204 148 196Z" fill="#DE4298" opacity="0.85" />
      <path d="M236 268C224 260 212 266 216 278C228 282 236 276 236 268Z" fill="#C82D84" opacity="0.8" />
    </svg>
  )
}
