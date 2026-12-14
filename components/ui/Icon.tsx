// Conjunto único de ícones do sistema: lucide-react.
// Telas importam daqui (não direto da biblioteca, nem emoji/SVG solto).
import {
  Plus, Pencil, Ban, RotateCcw, Search, Check, ChevronUp, ChevronDown, ChevronsUpDown, Warehouse,
  type LucideIcon,
} from 'lucide-react'

const ICONS = {
  add: Plus,
  edit: Pencil,
  deactivate: Ban,
  activate: RotateCcw,
  search: Search,
  success: Check,
  sortAsc: ChevronUp,
  sortDesc: ChevronDown,
  sortNone: ChevronsUpDown,
  deposit: Warehouse,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS

export default function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const Glyph = ICONS[name]
  return <Glyph size={size} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0 }} />
}
