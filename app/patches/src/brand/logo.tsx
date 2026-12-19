import { type ComponentProps } from "solid-js"

const MARK_PATH =
  "M4.25 3.25h5.5a8.25 8.25 0 0 1 0 16.5h-5.5V3.25Zm4.1 3.7v9.1h1.4a4.55 4.55 0 0 0 0-9.1h-1.4Z"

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
      <path
        d={MARK_PATH}
        fill="var(--icon-weak-base)"
        opacity="0.55"
        transform="translate(2.15 2.15) scale(0.82)"
      />
      <path d={MARK_PATH} fill="var(--surface-brand-base)" fill-rule="evenodd" />
      <circle cx="19.15" cy="19.15" r="1.85" fill="var(--icon-success-base)" />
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
      <path
        d={MARK_PATH}
        fill="var(--icon-weak-base)"
        opacity="0.5"
        transform="translate(22.4 32.4) scale(2.06)"
      />
      <path d={MARK_PATH} fill="var(--surface-brand-base)" fill-rule="evenodd" transform="translate(16 26) scale(2.06)" />
      <circle cx="60" cy="72" r="4.5" fill="var(--icon-success-base)" />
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
      aria-label="DevEco Code Community"
    >
      <g transform="translate(0 12)">
        <rect x="1" y="1" width="22" height="22" rx="6.5" fill="var(--surface-brand-base)" opacity="0.14" />
        <path
          d={MARK_PATH}
          fill="var(--icon-weak-base)"
          opacity="0.55"
          transform="translate(2.15 2.15) scale(0.82)"
        />
        <path d={MARK_PATH} fill="var(--surface-brand-base)" fill-rule="evenodd" />
        <circle cx="19.15" cy="19.15" r="1.85" fill="var(--icon-success-base)" />
      </g>
      <text
        x="37"
        y="31"
        fill="var(--text-strong)"
        font-family="'Segoe UI Variable Display', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="30"
        font-weight="650"
        letter-spacing="-1"
      >
        DevEco
      </text>
      <text
        x="38"
        y="44"
        fill="var(--text-weak)"
        font-family="'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei UI', sans-serif"
        font-size="8.5"
        font-weight="600"
        letter-spacing="3.05"
      >
        CODE COMMUNITY
      </text>
    </svg>
  )
}
