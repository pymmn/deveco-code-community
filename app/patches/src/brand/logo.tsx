import { type ComponentProps } from "solid-js"

const MarkGlyph = () => {
  return (
    <path
      d="M4.2 5.5 8.1 18.4 12 9.6l3.9 8.8 3.9-12.9"
      stroke="var(--surface-brand-base)"
      stroke-width="3.05"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  )
}

export const Mark = (props: { class?: string }) => {
  return (
    <svg
      data-component="logo-mark"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill="var(--surface-brand-base)" opacity="0.14" />
      <MarkGlyph />
    </svg>
  )
}

export const Splash = (props: Pick<ComponentProps<"svg">, "ref" | "class">) => {
  return (
    <svg
      ref={props.ref}
      data-component="logo-splash"
      classList={{ [props.class ?? ""]: !!props.class }}
      viewBox="0 0 80 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="12" y="22" width="56" height="56" rx="17" fill="var(--surface-brand-base)" opacity="0.12" />
      <g transform="translate(16 26) scale(2.06)">
        <MarkGlyph />
      </g>
    </svg>
  )
}

export const Logo = (props: { class?: string }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 260 48"
      fill="none"
      classList={{ [props.class ?? ""]: !!props.class }}
      role="img"
      aria-label="DevEco Code Workbench"
    >
      <g transform="translate(0 12)">
        <rect x="1" y="1" width="22" height="22" rx="6.5" fill="var(--surface-brand-base)" opacity="0.14" />
        <MarkGlyph />
      </g>
      <text
        x="36"
        y="31"
        fill="var(--text-strong)"
        font-family="'Segoe UI Variable Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="26.5"
        font-weight="650"
        letter-spacing="-0.7"
      >
        DevEco Code
      </text>
      <text
        x="37"
        y="44"
        fill="var(--text-weak)"
        font-family="'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="8.2"
        font-weight="600"
        letter-spacing="2.55"
      >
        WORKBENCH
      </text>
    </svg>
  )
}
