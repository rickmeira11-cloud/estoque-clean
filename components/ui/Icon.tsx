// Conjunto único de ícones do sistema: lucide-react.
// Telas importam daqui (não direto da biblioteca, nem emoji/SVG solto).
import {
  Plus, Pencil, Ban, RotateCcw, Search, Check, ChevronUp, ChevronDown, ChevronsUpDown, Warehouse, RefreshCw, CircleAlert, ArrowUp, ArrowDown, ArrowLeftRight, ArrowLeft, ScanLine, ChevronRight, FileText, FileSpreadsheet, TriangleAlert, CalendarDays, CircleDollarSign, ShieldCheck, Landmark, ChartColumn, Package, Church, UsersRound, KeyRound, ClipboardList, ShoppingCart, Trash2, X, Users, SlidersHorizontal, Pause, Play, Info, PartyPopper, UserPlus, Clock, Upload, LayoutGrid, List, Folder, MapPin, Bell, Wrench,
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
  sync: RefreshCw,
  error: CircleAlert,
  stockIn: ArrowUp,
  stockOut: ArrowDown,
  transfer: ArrowLeftRight,
  back: ArrowLeft,
  scan: ScanLine,
  chevron: ChevronRight,
  file: FileText,
  key: KeyRound,
  inventory: ClipboardList,
  cart: ShoppingCart,
  delete: Trash2,
  close: X,
  members: Users,
  fields: SlidersHorizontal,
  pause: Pause,
  play: Play,
  info: Info,
  celebrate: PartyPopper,
  userAdd: UserPlus,
  pending: Clock,
  upload: Upload,
  cards: LayoutGrid,
  list: List,
  folder: Folder,
  location: MapPin,
  notice: Bell,
  maintenance: Wrench,
  excel: FileSpreadsheet,
  pdf: FileText,
  warning: TriangleAlert,
  calendar: CalendarDays,
  money: CircleDollarSign,
  shield: ShieldCheck,
  building: Landmark,
  chart: ChartColumn,
  box: Package,
  church: Church,
  groups: UsersRound,
} satisfies Record<string, LucideIcon>

export type IconName = keyof typeof ICONS

export default function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const Glyph = ICONS[name]
  return <Glyph size={size} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0 }} />
}
