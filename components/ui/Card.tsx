import type { HTMLAttributes, Ref } from 'react'

export default function Card({ className = '', ref, ...props }: HTMLAttributes<HTMLDivElement> & { ref?: Ref<HTMLDivElement> }) {
  return <div ref={ref} className={`ui-card ${className}`} {...props} />
}
