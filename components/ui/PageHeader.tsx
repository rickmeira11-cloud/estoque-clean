import type { ReactNode } from 'react'

export default function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="ui-page-head">
      <div>
        <h1 className="ui-title">{title}</h1>
        {description && <p className="ui-description">{description}</p>}
      </div>
      {action}
    </header>
  )
}
