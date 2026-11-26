/** 共用点赞图标。使用内联路径，设备无需 emoji 字体。 */
export function PictureSuccessIcon({ label, className }: { label: string; className?: string }) {
  return <svg viewBox="0 0 24 24" role="img" aria-label={label} class={className}>
    <path fill="currentColor" stroke="#15314b" stroke-width=".55" stroke-linejoin="round"
      d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z" />
  </svg>;
}
