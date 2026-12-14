import Icon from './Icon'

export type View = 'cards' | 'list'

export default function ViewToggle({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <div className="ui-segment">
      {(['cards', 'list'] as const).map(v => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          <Icon name={v} size={14} />{v === 'cards' ? 'Cards' : 'Lista'}
        </button>
      ))}
    </div>
  )
}
