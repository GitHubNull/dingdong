<template>
  <svg
    class="startup-art-svg startup-art-modern"
    viewBox="0 0 920 520"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="mod-hull" x1="80" y1="90" x2="820" y2="450" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#0b1120" />
        <stop offset="48%" stop-color="#111a2e" />
        <stop offset="82%" stop-color="#172442" />
        <stop offset="100%" stop-color="#0d1528" />
      </linearGradient>
      <linearGradient id="mod-smoke" x1="390" y1="250" x2="740" y2="250" gradientUnits="userSpaceOnUse">
        <stop stop-color="#23385f" stop-opacity="0" />
        <stop offset=".65" stop-color="#23385f" stop-opacity=".42" />
        <stop offset="1" stop-color="#23385f" stop-opacity=".12" />
      </linearGradient>
      <linearGradient id="mod-hull-rim" x1="100" y1="115" x2="810" y2="390" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.32" />
        <stop offset="50%" stop-color="#ff7a2f" stop-opacity="0.45" />
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.22" />
      </linearGradient>
      <radialGradient id="mod-core-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ff9248" stop-opacity="0.95" />
        <stop offset="35%" stop-color="#ff6520" stop-opacity="0.48" />
        <stop offset="72%" stop-color="#38bdf8" stop-opacity="0.16" />
        <stop offset="100%" stop-color="#0b1120" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="mod-beam-orange" x1="600" y1="228" x2="360" y2="95" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ff7a2f" stop-opacity="0.58" />
        <stop offset="55%" stop-color="#ff5e1a" stop-opacity="0.16" />
        <stop offset="100%" stop-color="#ff5e1a" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="mod-beam-cyan" x1="615" y1="242" x2="865" y2="115" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55" />
        <stop offset="60%" stop-color="#22d3ee" stop-opacity="0.16" />
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="mod-beam-violet" x1="605" y1="258" x2="770" y2="475" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#818cf8" stop-opacity="0.45" />
        <stop offset="65%" stop-color="#6366f1" stop-opacity="0.12" />
        <stop offset="100%" stop-color="#6366f1" stop-opacity="0" />
      </linearGradient>
      <radialGradient id="mod-metal-dome" cx="34%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#e2e8f0" />
        <stop offset="22%" stop-color="#7c90b0" />
        <stop offset="56%" stop-color="#2b3a58" />
        <stop offset="86%" stop-color="#131c30" />
        <stop offset="100%" stop-color="#0b1120" />
      </radialGradient>
      <linearGradient id="mod-metal-arm" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#cbd5e1" />
        <stop offset="45%" stop-color="#475569" />
        <stop offset="100%" stop-color="#0f172a" />
      </linearGradient>
      <linearGradient id="mod-shard-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#7dd3fc" stop-opacity="0.92" />
        <stop offset="50%" stop-color="#0284c7" stop-opacity="0.72" />
        <stop offset="100%" stop-color="#0c4a6e" stop-opacity="0.88" />
      </linearGradient>
      <linearGradient id="mod-shard-orange" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fdba74" stop-opacity="0.95" />
        <stop offset="50%" stop-color="#ea580c" stop-opacity="0.78" />
        <stop offset="100%" stop-color="#7c2d12" stop-opacity="0.9" />
      </linearGradient>
      <filter id="mod-shadow" x="-12%" y="-14%" width="128%" height="136%">
        <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#020617" flood-opacity="0.62" />
      </filter>
      <filter id="mod-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="5" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    <!-- 有机撕裂火焰暗夜剪影（左侧圆润文本舱 + 右/上/下破界烟焰尖峰） -->
    <g filter="url(#mod-shadow)">
      <path
        d="M116 122 H374
           C420 122 456 106 498 84
           C524 70 546 46 576 34
           C565 62 560 76 588 70
           C618 63 650 38 692 26
           C674 62 666 84 700 84
           C744 84 786 64 836 52
           C806 94 782 118 812 138
           C844 160 868 178 886 212
           C846 210 822 224 836 254
           C850 282 862 318 840 356
           C814 344 794 358 784 386
           C772 418 756 446 720 474
           C712 442 694 432 666 450
           C636 470 598 486 552 492
           C560 458 544 436 508 432
           C466 426 432 416 382 416 H116
           C88 416 68 396 68 368 V170
           C68 142 88 122 116 122 Z"
        fill="url(#mod-hull)"
      />
      <!-- 二层深蓝流体烟纹增加轮廓纵深 -->
      <path
        d="M410 124
           C482 112 528 72 608 58
           C662 48 722 72 786 92
           C744 126 756 164 814 196
           C766 226 758 286 792 332
           C746 346 726 392 692 436
           C636 424 584 446 534 456
           C524 414 476 402 416 404 Z"
        fill="url(#mod-smoke)"
      />
      <path
        d="M116 122 H374 C420 122 456 106 498 84 C524 70 546 46 576 34"
        stroke="url(#mod-hull-rim)"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    </g>

    <g fill="#314466" opacity=".26">
      <path d="M390 155 C455 155 443 117 490 125 C526 131 520 93 552 92 C519 114 554 147 507 149 C470 151 463 180 420 172 Z" />
      <path d="M715 145 C748 106 793 153 833 130 C813 162 773 146 752 174 C732 200 702 192 685 211 C690 178 714 185 715 145 Z" />
      <path d="M748 278 C788 234 816 280 847 255 C835 290 801 278 786 315 C774 339 746 321 724 348 C727 310 758 318 748 278 Z" />
      <path d="M578 400 C620 361 654 412 696 388 C674 420 633 393 618 436 C599 462 569 437 541 453 C552 426 584 425 578 400 Z" />
      <path d="M346 281 C389 244 420 277 456 251 C439 294 405 274 382 302 C366 325 335 310 312 326 C323 303 351 307 346 281 Z" />
    </g>
    <!-- 细微战术网格纹理（仅在内部衰减，无硬边框） -->
    <g opacity="0.14" stroke="#38bdf8" stroke-width="0.75">
      <path d="M430 160 H760 M415 210 H790 M415 260 H805 M430 310 H780 M460 360 H740" stroke-dasharray="3 9" />
      <path d="M490 110 V410 M555 85 V435 M620 75 V445 M685 95 V425 M750 130 V390" stroke-dasharray="3 9" />
    </g>

    <!-- 三道实时扫掠体积光锥 -->
    <g style="mix-blend-mode: screen">
      <polygon class="mod-beam-a" points="602,238 332,62 438,16" fill="url(#mod-beam-orange)" />
      <polygon class="mod-beam-b" points="618,238 892,82 912,188" fill="url(#mod-beam-cyan)" />
      <polygon class="mod-beam-c" points="608,252 824,458 686,506" fill="url(#mod-beam-violet)" />
    </g>

    <!-- 核心橙青能量光晕 -->
    <circle class="mod-pulse" cx="606" cy="244" r="142" fill="url(#mod-core-glow)" />

    <!-- 破界机械探测臂与高能数据包光缆（物理伸出异形轮廓外） -->
    <g class="mod-cables">
      <path
        d="M548 258 C492 276 462 324 416 346"
        stroke="url(#mod-metal-arm)"
        stroke-width="8"
        stroke-linecap="round"
      />
      <path
        d="M548 258 C492 276 462 324 416 346"
        stroke="#38bdf8"
        stroke-width="2"
        stroke-dasharray="10 14"
        class="mod-dash-flow"
      />
      <path
        d="M652 212 C710 182 762 126 836 106"
        stroke="url(#mod-metal-arm)"
        stroke-width="9"
        stroke-linecap="round"
      />
      <path
        d="M652 212 C710 182 762 126 836 106"
        stroke="#ff7a2f"
        stroke-width="2.2"
        stroke-dasharray="12 12"
        class="mod-dash-flow-fast"
      />
      <path
        d="M648 278 C714 316 764 366 842 384"
        stroke="url(#mod-metal-arm)"
        stroke-width="8"
        stroke-linecap="round"
      />
      <path
        d="M648 278 C714 316 764 366 842 384"
        stroke="#38bdf8"
        stroke-width="2"
        stroke-dasharray="10 12"
        class="mod-dash-flow"
      />
      <path
        d="M578 186 C546 128 538 82 564 32"
        stroke="url(#mod-metal-arm)"
        stroke-width="7"
        stroke-linecap="round"
      />
      <path
        d="M578 186 C546 128 538 82 564 32"
        stroke="#ff9248"
        stroke-width="1.8"
        stroke-dasharray="8 10"
        class="mod-dash-flow-fast"
      />
    </g>

    <!-- 全息轨道环（倾斜 3D 透视） -->
    <g class="mod-orbit-group">
      <ellipse
        cx="606"
        cy="244"
        rx="156"
        ry="52"
        transform="rotate(-19 606 244)"
        stroke="#38bdf8"
        stroke-opacity="0.52"
        stroke-width="1.6"
        stroke-dasharray="16 8 4 8"
      />
      <ellipse
        cx="606"
        cy="244"
        rx="124"
        ry="42"
        transform="rotate(24 606 244)"
        stroke="#ff7a2f"
        stroke-opacity="0.62"
        stroke-width="1.8"
        stroke-dasharray="28 12"
      />
    </g>

    <!-- 3D 磨砂钛合金「暗夜探针钟」主英雄（高光、折射、扫描眼） -->
    <g class="mod-sentinel">
      <!-- 外铠甲护盾 -->
      <path
        d="M606 144 C658 144 694 188 696 254 L710 288 C672 304 540 304 502 288 L516 254 C518 188 554 144 606 144 Z"
        fill="url(#mod-metal-dome)"
        stroke="#94a3b8"
        stroke-opacity="0.45"
        stroke-width="1.5"
      />
      <!-- 顶部信号冠座 -->
      <rect x="594" y="122" width="24" height="24" rx="8" fill="url(#mod-metal-arm)" stroke="#e2e8f0" stroke-opacity="0.4" />
      <circle cx="606" cy="116" r="8" fill="#ff7a2f" filter="url(#mod-glow)" />
      <!-- 左侧高光切面 -->
      <path
        d="M554 168 C536 196 530 232 528 268"
        stroke="#e2e8f0"
        stroke-opacity="0.55"
        stroke-width="4"
        stroke-linecap="round"
      />
      <!-- 中心深空镜头舱 -->
      <circle cx="606" cy="232" r="44" fill="#070d1a" stroke="#38bdf8" stroke-opacity="0.72" stroke-width="2.4" />
      <circle cx="606" cy="232" r="32" fill="#0e1b33" stroke="#ff7a2f" stroke-opacity="0.55" stroke-width="1.6" stroke-dasharray="14 6" class="mod-reticle" />
      <!-- 扫描核心瞳孔 -->
      <g class="mod-eye">
        <circle cx="606" cy="232" r="16" fill="#ff6b22" filter="url(#mod-glow)" />
        <circle cx="606" cy="232" r="8" fill="#fff7ed" />
        <circle cx="599" cy="225" r="3.5" fill="#ffffff" />
      </g>
      <!-- 底部悬垂共振撞锤 -->
      <ellipse cx="606" cy="296" rx="78" ry="12" fill="#0b1222" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1.2" />
      <circle cx="606" cy="306" r="16" fill="url(#mod-metal-dome)" stroke="#ff8f44" stroke-width="2" />
      <circle cx="606" cy="306" r="6" fill="#38bdf8" filter="url(#mod-glow)" />
    </g>

    <!-- 3 枚破界悬浮的全息协议晶体碎片（探出透明区域） -->
    <g class="mod-shard-1" filter="url(#mod-glow)">
      <polygon points="846,84 880,104 862,140 826,120" fill="url(#mod-shard-orange)" stroke="#ffedd5" stroke-width="1.2" />
      <text x="838" y="116" fill="#fff7ed" font-size="9.5" font-weight="700" font-family="var(--font-mono)">TLS</text>
    </g>
    <g class="mod-shard-2" filter="url(#mod-glow)">
      <polygon points="842,356 884,376 868,412 826,392" fill="url(#mod-shard-cyan)" stroke="#e0f2fe" stroke-width="1.2" />
      <text x="836" y="388" fill="#f0f9ff" font-size="9" font-weight="700" font-family="var(--font-mono)">HTTP/2</text>
    </g>
    <g class="mod-shard-3" filter="url(#mod-glow)">
      <polygon points="552,14 588,28 574,60 538,46" fill="url(#mod-shard-cyan)" stroke="#e0f2fe" stroke-width="1.2" />
      <text x="548" y="40" fill="#f0f9ff" font-size="9" font-weight="700" font-family="var(--font-mono)">200</text>
    </g>
  </svg>
</template>

<style scoped>
.startup-art-modern {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.mod-sentinel {
  transform-origin: 606px 240px;
  animation: mod-hover 4.2s ease-in-out infinite;
}
.mod-eye {
  transform-origin: 606px 232px;
  animation: mod-scan 3.4s ease-in-out infinite;
}
.mod-reticle {
  transform-origin: 606px 232px;
  animation: mod-spin 11s linear infinite;
}
.mod-beam-a {
  transform-origin: 602px 238px;
  animation: mod-sweep-a 5.4s ease-in-out infinite;
}
.mod-beam-b {
  transform-origin: 618px 238px;
  animation: mod-sweep-b 6.2s ease-in-out infinite;
}
.mod-beam-c {
  transform-origin: 608px 252px;
  animation: mod-sweep-a 7s ease-in-out infinite reverse;
}
.mod-pulse {
  transform-origin: 606px 244px;
  animation: mod-breathe 2.6s ease-in-out infinite;
}
.mod-dash-flow {
  animation: mod-dash 1.8s linear infinite;
}
.mod-dash-flow-fast {
  animation: mod-dash 1.1s linear infinite;
}
.mod-shard-1 {
  animation: mod-float-a 3.8s ease-in-out infinite;
}
.mod-shard-2 {
  animation: mod-float-b 4.4s ease-in-out infinite;
}
.mod-shard-3 {
  animation: mod-float-a 3.4s ease-in-out infinite reverse;
}

@keyframes mod-hover {
  0%, 100% { transform: translateY(0px) rotate(-1.5deg); }
  50% { transform: translateY(-9px) rotate(1.5deg); }
}
@keyframes mod-scan {
  0%, 100% { transform: translateX(-5px); }
  50% { transform: translateX(6px); }
}
@keyframes mod-spin {
  to { transform: rotate(360deg); }
}
@keyframes mod-sweep-a {
  0%, 100% { transform: rotate(-6deg); opacity: 0.72; }
  50% { transform: rotate(7deg); opacity: 1; }
}
@keyframes mod-sweep-b {
  0%, 100% { transform: rotate(6deg); opacity: 0.86; }
  50% { transform: rotate(-8deg); opacity: 0.56; }
}
@keyframes mod-breathe {
  0%, 100% { transform: scale(0.94); opacity: 0.8; }
  50% { transform: scale(1.08); opacity: 1; }
}
@keyframes mod-dash {
  to { stroke-dashoffset: -48; }
}
@keyframes mod-float-a {
  0%, 100% { transform: translate(0, 0) rotate(-3deg); }
  50% { transform: translate(4px, -10px) rotate(4deg); }
}
@keyframes mod-float-b {
  0%, 100% { transform: translate(0, 0) rotate(3deg); }
  50% { transform: translate(-5px, -8px) rotate(-4deg); }
}
</style>
