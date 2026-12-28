// 统一的内联 SVG 图标组件：不依赖任何外部图标库或字体文件。
// 全部图标使用 currentColor 描边，随主题色自动适配亮/暗模式与不同按钮状态。

const ICONS = {
  // 模块图标
  tasks: (
    <>
      <path d="M10 6h10M10 12h10M10 18h10" />
      <path d="m3.2 5.4 1.5 1.5 2.4-2.6" />
      <path d="m3.2 11.4 1.5 1.5 2.4-2.6" />
      <circle cx="4.6" cy="17.8" r="1.5" />
    </>
  ),
  ideas: (
    <>
      <path d="M9.5 18h5" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6v.5h5.4v-.5c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3Z" />
    </>
  ),
  memos: (
    <>
      <path d="M5 4.5h9.5L19 9v10.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1Z" />
      <path d="M14 4.5V9h4.5" />
      <path d="M7.5 13h8M7.5 16.5h5.5" />
    </>
  ),
  clips: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.2" />
      <path d="M9 4.5V3.4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.1" />
      <path d="M8.8 10.5h6.4M8.8 14.2h4.6" />
    </>
  ),
  reviews: (
    <>
      <path d="M20 14.5A8 8 0 0 1 9.5 4 8.2 8.2 0 1 0 20 14.5Z" />
      <path d="M17.5 3v3.2M20.9 5.8h-3.2" />
    </>
  ),
  resources: (
    <>
      <path d="M3.5 7.2A1.7 1.7 0 0 1 5.2 5.5h3.6l1.8 2.2h8.2a1.7 1.7 0 0 1 1.7 1.7v7.4a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7Z" />
      <path d="M8 14h8" />
    </>
  ),
  archives: (
    <>
      <path d="M3.6 8.4h16.8v10.2a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8Z" />
      <path d="M3 3.6h18v4.8H3Z" />
      <path d="M9.6 12.4h4.8" />
    </>
  ),
  tags: (
    <>
      <path d="M11.4 3.6H5.4a1.8 1.8 0 0 0-1.8 1.8v6l9.2 9.2a1.8 1.8 0 0 0 2.6 0l4.6-4.6a1.8 1.8 0 0 0 0-2.6Z" />
      <circle cx="8.1" cy="8.1" r="1.4" />
    </>
  ),

  // 通用操作图标
  search: (
    <>
      <circle cx="11" cy="11" r="6.4" />
      <path d="m16 16 4 4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m4.5 12.5 5 5L20 7" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  user: (
    <>
      <circle cx="12" cy="8.4" r="3.6" />
      <path d="M4.8 20c.6-3.6 3.6-5.6 7.2-5.6s6.6 2 7.2 5.6" />
    </>
  ),
  logout: (
    <>
      <path d="M14 5.4V4a1 1 0 0 0-1-1H5.6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1H13a1 1 0 0 0 1-1v-1.4" />
      <path d="M10 12h10M17 8.8 20.4 12 17 15.2" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4l11-11-4-4L4 16Z" />
      <path d="m14.5 5.5 4 4" />
    </>
  ),
  trash: (
    <>
      <path d="M4.4 7h15.2" />
      <path d="M9.4 7V4.6a1 1 0 0 1 1-1h3.2a1 1 0 0 1 1 1V7" />
      <path d="M6.4 7l.9 12a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.6 7" />
      <path d="M10.4 11v6M13.6 11v6" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16.5V4.5" />
      <path d="m7.4 9.1 4.6-4.6 4.6 4.6" />
      <path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3" />
    </>
  ),
  copy: (
    <>
      <rect x="8.6" y="8.6" width="11.4" height="11.4" rx="2.2" />
      <path d="M15.4 5.4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.4a2 2 0 0 0 2 2" />
    </>
  ),
  link: (
    <>
      <path d="M10.4 13.6a3.6 3.6 0 0 0 5.1 0l2.8-2.8a3.6 3.6 0 0 0-5.1-5.1l-1.4 1.4" />
      <path d="M13.6 10.4a3.6 3.6 0 0 0-5.1 0l-2.8 2.8a3.6 3.6 0 0 0 5.1 5.1l1.4-1.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6V12l3.2 1.9" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5.4" width="16" height="15" rx="2.2" />
      <path d="M4 10h16M8.6 3.4v3.6M15.4 3.4v3.6" />
    </>
  ),
  filter: <path d="M4 6h16l-6.3 7.4v5.5l-3.4 1.7v-7.2Z" />,
  refresh: (
    <>
      <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.3" />
      <path d="M19.8 4.4v4.2h-4.2" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3.5 13.9 9l5.6 1.9-5.6 1.9L12 18.4l-1.9-5.6L4.5 10.9 10.1 9Z" />
      <path d="M18.6 17.2l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7Z" />
    </>
  ),
  inbox: (
    <>
      <path d="M3.6 12.6 6 5.4a1.8 1.8 0 0 1 1.7-1.2h8.6A1.8 1.8 0 0 1 18 5.4l2.4 7.2v4.6a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8Z" />
      <path d="M3.6 12.6h4.2l1 2.2h6.4l1-2.2h4.2" />
    </>
  ),
  image: (
    <>
      <rect x="3.6" y="4.6" width="16.8" height="14.8" rx="2.2" />
      <circle cx="8.6" cy="9.6" r="1.5" />
      <path d="m4.4 17.4 4.4-4.4 3 3 3.2-3.2 4.4 4.4" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.4-5.5 6.4-10.4A6.4 6.4 0 0 0 5.6 10.6C5.6 15.5 12 21 12 21Z" />
      <circle cx="12" cy="10.4" r="2.2" />
    </>
  ),
  star: <path d="m12 4 2.5 5.2 5.5.8-4 3.9 1 5.6-5-2.8-5 2.8 1-5.6-4-3.9 5.5-.8Z" />,
  chevronRight: <path d="m9.5 5.5 7 6.5-7 6.5" />,
  chevronDown: <path d="m5.5 9.5 6.5 7 6.5-7" />,
  more: (
    <>
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </>
  ),
  bolt: <path d="M13.6 2.8 5.4 13.6h5.2l-.8 7.6 8.2-10.8h-5.2Z" />,
}

export default function Icon({ name, size = 18, className = '', strokeWidth = 1.7, ...rest }) {
  const node = ICONS[name]
  if (!node) return null
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {node}
    </svg>
  )
}

export const ICON_NAMES = Object.keys(ICONS)
