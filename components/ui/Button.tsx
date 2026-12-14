import type { ButtonHTMLAttributes } from 'react'
import Icon, { type IconName } from './Icon'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger'
  size?: 'md' | 'sm'
  icon?: IconName
}

export default function Button({ variant = 'secondary', size = 'md', icon, className = '', type = 'button', children, ...props }: Props) {
  return (
    <button type={type} className={`ui-btn ui-btn-${variant} ui-btn-${size} ${className}`} {...props}>
      {icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children}
    </button>
  )
}
