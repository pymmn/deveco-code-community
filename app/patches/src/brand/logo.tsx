import { type ComponentProps } from "solid-js"

const MarkTiles = () => {
  return (
    <>
      <rect x="4" y="4.5" width="16" height="5.5" rx="2.2" fill="var(--surface-brand-base)" />
      <rect
        x="9.25"
        y="12"
        width="5.5"
        height="7.5"
        rx="2"
        fill="var(--surface-brand-base)"
        opacity="0.82"
      />
      <rect x="4.75" y="16.25" width="3.25" height="3.25" rx="1.1" fill="var(--icon-weak-base)" opacity="0.48" />
      <rect x="16" y="16.25" width="3.25" height="3.25" rx="1.1" fill="var(--icon-success-base)" />
    </>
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
      <MarkTiles />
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
        <MarkTiles />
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
      aria-label="Tessera Workbench"
    >
      <g transform="translate(0 12)">
        <rect x="1" y="1" width="22" height="22" rx="6.5" fill="var(--surface-brand-base)" opacity="0.14" />
        <MarkTiles />
      </g>
      <text
        x="37"
        y="31"
        fill="var(--text-strong)"
        font-family="'Segoe UI Variable Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="29"
        font-weight="650"
        letter-spacing="-0.9"
      >
        Tessera
      </text>
      <text
        x="38"
        y="44"
        fill="var(--text-weak)"
        font-family="'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="8.2"
        font-weight="600"
        letter-spacing="2.7"
      >
        WORKBENCH
      </text>
    </svg>
  )
}
