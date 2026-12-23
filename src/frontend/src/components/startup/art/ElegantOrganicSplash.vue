<template>
  <svg
    class="startup-art-svg startup-art-elegant"
    viewBox="0 0 920 520"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="ele-ink-hull" x1="70" y1="115" x2="835" y2="430" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#110d0a" />
        <stop offset="48%" stop-color="#1a130e" />
        <stop offset="82%" stop-color="#261b12" />
        <stop offset="100%" stop-color="#130e0a" />
      </linearGradient>
      <radialGradient id="ele-moon" cx="42%" cy="38%" r="62%">
        <stop offset="0%" stop-color="#fffbeb" />
        <stop offset="42%" stop-color="#fde68a" />
        <stop offset="76%" stop-color="#d97706" stop-opacity="0.72" />
        <stop offset="100%" stop-color="#d97706" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="ele-moon-halo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef3c7" stop-opacity="0.48" />
        <stop offset="55%" stop-color="#d4af37" stop-opacity="0.18" />
        <stop offset="100%" stop-color="#d4af37" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="ele-gold-bell" x1="560" y1="145" x2="725" y2="335" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef3c7" />
        <stop offset="22%" stop-color="#f5c96b" />
        <stop offset="54%" stop-color="#b47b21" />
        <stop offset="82%" stop-color="#6b4410" />
        <stop offset="100%" stop-color="#3b2307" />
      </linearGradient>
      <linearGradient id="ele-gold-vein" x1="390" y1="390" x2="795" y2="215" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.1" />
        <stop offset="35%" stop-color="#fbbf24" stop-opacity="0.85" />
        <stop offset="70%" stop-color="#fef9c3" stop-opacity="0.95" />
        <stop offset="100%" stop-color="#d97706" stop-opacity="0.15" />
      </linearGradient>
      <linearGradient id="ele-lacquer-beam" x1="470" y1="92" x2="835" y2="112" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#3b2416" />
        <stop offset="50%" stop-color="#5c361d" />
        <stop offset="100%" stop-color="#22130a" />
      </linearGradient>
      <linearGradient id="ele-mist" x1="420" y1="340" x2="860" y2="370" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#fde68a" stop-opacity="0" />
        <stop offset="45%" stop-color="#f3d285" stop-opacity="0.22" />
        <stop offset="100%" stop-color="#fde68a" stop-opacity="0" />
      </linearGradient>
      <filter id="ele-shadow" x="-12%" y="-14%" width="128%" height="136%">
        <feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#090603" flood-opacity="0.58" />
      </filter>
      <filter id="ele-glow" x="-35%" y="-35%" width="170%" height="170%">
        <feGaussianBlur stdDeviation="5" result="b" />
        <feMerge>
          <feMergeNode in="b" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    <!-- 破界升起的香槟满月与月晕（物理探出剪影顶部透明区） -->
    <g class="ele-moon-group">
      <circle cx="660" cy="144" r="142" fill="url(#ele-moon-halo)" />
      <circle cx="660" cy="134" r="82" fill="url(#ele-moon)" />
    </g>

    <!-- 墨韵卷轴 + 水墨飞白行云剪影（左侧温润漆器弧边 + 右侧潇洒泼墨飞白与云峰） -->
    <g filter="url(#ele-shadow)">
      <path
        d="M112 128 H378
           C436 128 486 112 544 108
           C596 104 656 122 722 114
           C768 108 814 96 862 104
           C832 132 820 156 846 184
           C872 212 886 248 866 286
           C840 278 820 296 836 330
           C848 358 830 398 784 426
           C744 450 704 432 666 456
           C618 486 558 492 500 472
           C452 454 424 416 368 416 H112
           C84 416 64 394 64 366 V178
           C64 150 84 128 112 128 Z"
        fill="url(#ele-ink-hull)"
      />
      <!-- 宋画远山层叠（墨色 + 金缮裂金脉络） -->
      <path
        d="M416 414
           C462 340 502 296 544 316
           C582 334 616 266 668 258
           C718 250 756 312 802 308
           C820 356 798 408 756 432
           C686 456 594 480 510 468
           C468 456 438 432 416 414 Z"
        fill="#221912"
        fill-opacity="0.88"
      />
      <path
        d="M446 408 C496 350 538 326 588 336 C638 346 676 286 734 294 C766 298 794 334 824 342"
        stroke="url(#ele-gold-vein)"
        stroke-width="2"
        stroke-linecap="round"
        class="ele-kintsugi"
      />
      <!-- 流金祥云薄雾 -->
      <path
        d="M428 366 C508 344 584 378 672 356 C746 338 806 368 874 346"
        stroke="url(#ele-mist)"
        stroke-width="18"
        stroke-linecap="round"
      />
    </g>

    <!-- 飞白枯笔余韵（伸向右侧透明空间） -->
    <g stroke="#291e16" stroke-linecap="round" opacity="0.72">
      <path d="M806 138 C846 132 874 126 904 118" stroke-width="5" />
      <path d="M824 152 C858 148 882 146 908 144" stroke-width="2.4" stroke-dasharray="18 8 6 8" />
      <path d="M790 404 C832 412 864 416 896 408" stroke-width="3.6" />
    </g>

    <!-- 破界悬钟紫檀横梁 + 流苏金铆 -->
    <g>
      <path
        d="M524 94 C612 86 720 82 848 90 C862 91 868 104 852 108 C734 102 620 106 524 110 Z"
        fill="url(#ele-lacquer-beam)"
        stroke="#d4af37"
        stroke-opacity="0.45"
        stroke-width="1.2"
      />
      <circle cx="848" cy="99" r="7" fill="#f5c96b" stroke="#78350f" stroke-width="1.5" />
      <circle cx="534" cy="102" r="6" fill="#f5c96b" stroke="#78350f" stroke-width="1.5" />
    </g>

    <!-- 3D 浮雕古铜鎏金「叮咚古钟」（真实摆锤慢悠悠轻荡） -->
    <g class="ele-bell-swing">
      <!-- 钟纽与鎏金挂环 -->
      <path d="M652 102 V136 M668 102 V136" stroke="#f5c96b" stroke-width="4" stroke-linecap="round" />
      <path d="M640 144 C640 124 680 124 680 144" stroke="#fef3c7" stroke-width="6" stroke-linecap="round" />
      <!-- 钟身立体曲面 -->
      <path
        d="M660 146
           C706 146 734 188 742 254
           L758 308
           C726 328 594 328 562 308
           L578 254
           C586 188 614 146 660 146 Z"
        fill="url(#ele-gold-bell)"
        stroke="#fef3c7"
        stroke-opacity="0.58"
        stroke-width="1.6"
      />
      <!-- 左侧高光弧 + 浮雕祥云纹带 -->
      <path d="M610 174 C596 206 592 246 586 292" stroke="#fffbeb" stroke-opacity="0.62" stroke-width="4.5" stroke-linecap="round" />
      <path d="M582 254 C622 268 698 268 738 254" stroke="#fef3c7" stroke-opacity="0.65" stroke-width="2" />
      <path d="M572 284 C618 300 702 300 748 284" stroke="#fde68a" stroke-opacity="0.72" stroke-width="2.4" />
      <!-- 篆韵装饰双点 -->
      <circle cx="634" cy="222" r="4.5" fill="#fef3c7" fill-opacity="0.75" />
      <circle cx="660" cy="226" r="5" fill="#fffbeb" fill-opacity="0.88" />
      <circle cx="686" cy="222" r="4.5" fill="#fef3c7" fill-opacity="0.75" />
      <!-- 钟口阴影与悬垂青玉流苏撞锤 -->
      <ellipse cx="660" cy="312" rx="92" ry="13" fill="#211206" stroke="#f5c96b" stroke-opacity="0.45" />
      <circle cx="660" cy="322" r="14" fill="url(#ele-gold-bell)" stroke="#fef3c7" stroke-width="1.5" />
      <path d="M660 336 V374" stroke="#e11d48" stroke-width="3" stroke-linecap="round" />
      <path d="M654 374 L660 402 L666 374 Z" fill="#e11d48" opacity="0.88" />
    </g>

    <!-- 破界摇曳的金竹枝与银杏叶 -->
    <g class="ele-bamboo">
      <path d="M778 446 C796 364 818 286 854 202" stroke="#d4af37" stroke-width="3.2" stroke-linecap="round" />
      <path d="M816 298 C846 276 874 264 904 256" stroke="#f5c96b" stroke-width="2" stroke-linecap="round" />
      <path d="M838 242 C864 218 886 206 908 198" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" />
      <path d="M852 204 C870 186 892 178 908 184 C892 198 872 206 852 204 Z" fill="#f5c96b" fill-opacity="0.86" />
      <path d="M836 276 C862 268 888 272 902 284 C878 292 854 288 836 276 Z" fill="#d4af37" fill-opacity="0.82" />
      <path d="M808 328 C836 322 862 330 878 344 C852 350 826 342 808 328 Z" fill="#f5c96b" fill-opacity="0.72" />
    </g>

    <!-- 朱砂小印（东方画押，点亮整体雅韵） -->
    <g transform="translate(462, 162)" filter="url(#ele-glow)">
      <rect width="26" height="26" rx="4" fill="#b91c1c" stroke="#fca5a5" stroke-opacity="0.45" stroke-width="1" />
      <text x="13" y="18" text-anchor="middle" fill="#fef2f2" font-size="13" font-weight="700">叮</text>
    </g>
  </svg>
</template>

<style scoped>
.startup-art-elegant {
  width: 100%;
  height: 100%;
  overflow: visible;
}
.ele-bell-swing {
  transform-origin: 660px 102px;
  animation: ele-pendulum 5.2s ease-in-out infinite;
}
.ele-moon-group {
  transform-origin: 660px 134px;
  animation: ele-moon-glow 6s ease-in-out infinite;
}
.ele-bamboo {
  transform-origin: 778px 446px;
  animation: ele-sway 5.8s ease-in-out infinite;
}
.ele-kintsugi {
  animation: ele-shimmer 4s ease-in-out infinite;
}

@keyframes ele-pendulum {
  0%, 100% { transform: rotate(-3.4deg); }
  50% { transform: rotate(3.4deg); }
}
@keyframes ele-moon-glow {
  0%, 100% { transform: scale(0.98); opacity: 0.92; }
  50% { transform: scale(1.03); opacity: 1; }
}
@keyframes ele-sway {
  0%, 100% { transform: rotate(-1.6deg); }
  50% { transform: rotate(2.2deg); }
}
@keyframes ele-shimmer {
  0%, 100% { opacity: 0.58; }
  50% { opacity: 1; }
}
</style>
