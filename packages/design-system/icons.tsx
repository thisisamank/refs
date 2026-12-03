import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  AtSign,
  BookOpen,
  Bot,
  Box,
  Building2,
  Calendar,
  ChartLine,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleStop,
  CircleDot,
  CircleQuestionMark,
  CircleUserRound,
  CircleX,
  Clock,
  Compass,
  Copy,
  CornerDownRight,
  Database,
  Ellipsis,
  File,
  FileCode,
  FileQuestionMark,
  Folder,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  GitFork,
  GitMerge,
  GitPullRequest,
  HardDrive,
  History,
  Hourglass,
  House,
  Info,
  KeyRound,
  Layers,
  ListChecks,
  LoaderCircle,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  Network,
  PanelLeft,
  Pencil,
  Play,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Route,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SquareCheck,
  SquareTerminal,
  Sun,
  Tag,
  Timer,
  Trash2,
  TriangleAlert,
  Type,
  UserRound,
  UsersRound,
  X,
  Zap,
  ChevronUp,
  Maximize2,
  Minimize2,
  Minus,
  Redo2,
  Scan,
  Search,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useId, type ReactElement, type ReactNode, type SVGProps } from "react";

/**
 * The refs icon set. Every icon in the product comes from this file, so the set can change in one place.
 * The glyphs are Lucide outlines, drawn with `currentColor` at one optical weight: a 1.5px stroke at every
 * size (see `.lucide` in styles.css). `bold` is for emphasis, and `fill` is the solid form of a status mark.
 */
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "ref"> {
  /** A number is pixels. The default follows the text size. */
  size?: number | string;
  weight?: "regular" | "bold" | "fill";
}

export type Icon = (props: IconProps) => ReactElement;

function outline(Glyph: LucideIcon, Solid?: Icon): Icon {
  return function OutlineIcon({ size = "1em", weight = "regular", ...props }) {
    if (weight === "fill" && Solid) return <Solid size={size} {...props} />;
    return <Glyph size={size} data-weight={weight === "regular" ? undefined : weight} {...props} />;
  };
}

/** A solid disc with its mark cut out, so the surface behind shows through in any theme. */
function disc(mark: ReactNode): Icon {
  return function SolidIcon({ size = "1em", weight: _weight, className, ...props }) {
    const mask = useId();
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden={props["aria-label"] ? undefined : true} className={`shrink-0 ${className ?? ""}`} {...props}>
        <mask id={mask}>
          <rect width="24" height="24" fill="#fff" />
          <g stroke="#000" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            {mark}
          </g>
        </mask>
        <circle cx="12" cy="12" r="10.5" fill="currentColor" mask={`url(#${mask})`} />
      </svg>
    );
  };
}

const SolidFolder: Icon = ({ size = "1em", weight: _weight, ...props }) => <Folder size={size} fill="currentColor" {...props} />;

export const ArrowBendDownRightIcon = outline(CornerDownRight);
export const ArrowClockwiseIcon = outline(RotateCw);
export const ArrowCounterClockwiseIcon = outline(RotateCcw);
export const ArrowLeftIcon = outline(ArrowLeft);
export const ArrowRightIcon = outline(ArrowRight);
export const ArrowUUpLeftIcon = outline(Undo2);
export const ArrowUUpRightIcon = outline(Redo2);
export const ArrowsClockwiseIcon = outline(RefreshCw);
export const ArrowsInIcon = outline(Minimize2);
export const ArrowsLeftRightIcon = outline(ArrowLeftRight);
export const ArrowsOutIcon = outline(Maximize2);
export const AtIcon = outline(AtSign);
export const BookOpenIcon = outline(BookOpen);
export const BroadcastIcon = outline(Radio);
export const BuildingsIcon = outline(Building2);
export const CalendarIcon = outline(Calendar);
export const CaretDownIcon = outline(ChevronDown);
export const CaretLeftIcon = outline(ChevronLeft);
export const CaretRightIcon = outline(ChevronRight);
export const CaretUpDownIcon = outline(ChevronsUpDown);
export const CaretUpIcon = outline(ChevronUp);
export const ChartLineUpIcon = outline(ChartLine);
export const ChatCircleIcon = outline(MessageCircle);
export const CheckCircleIcon = outline(CircleCheck, disc(<path d="m8.5 12.2 2.4 2.4 4.6-4.9" />));
export const CheckIcon = outline(Check);
export const CheckSquareIcon = outline(SquareCheck);
export const CircleDashedIcon = outline(CircleDashed);
export const MinusCircleIcon = outline(CircleMinus);
export const StopCircleIcon = outline(CircleStop);
export const CircleNotchIcon = outline(LoaderCircle);
export const ClockClockwiseIcon = outline(Timer);
export const ClockCounterClockwiseIcon = outline(History);
export const ClockIcon = outline(Clock);
export const CompassIcon = outline(Compass);
export const CopyIcon = outline(Copy);
export const CubeIcon = outline(Box);
export const DatabaseIcon = outline(Database);
export const DesktopIcon = outline(Monitor);
export const DotsThreeIcon = outline(Ellipsis);
export const EnvelopeSimpleIcon = outline(Mail);
export const FileCodeIcon = outline(FileCode);
export const FileDashedIcon = outline(FileQuestionMark);
export const FileIcon = outline(File);
export const FolderIcon = outline(Folder, SolidFolder);
export const FrameCornersIcon = outline(Scan);
export const GearIcon = outline(Settings);
export const GitBranchIcon = outline(GitBranch);
export const GitCommitIcon = outline(GitCommitHorizontal);
export const GitDiffIcon = outline(GitCompare);
export const GitForkIcon = outline(GitFork);
export const GitMergeIcon = outline(GitMerge);
export const GitPullRequestIcon = outline(GitPullRequest);
export const HardDrivesIcon = outline(HardDrive);
export const HourglassIcon = outline(Hourglass);
export const HouseIcon = outline(House);
export const InfoIcon = outline(Info);
export const KeyIcon = outline(KeyRound);
export const LightningIcon = outline(Zap);
export const ListChecksIcon = outline(ListChecks);
export const ListIcon = outline(Menu);
export const LockIcon = outline(Lock);
export const MagnifyingGlassIcon = outline(Search);
export const MinusIcon = outline(Minus);
export const MoonIcon = outline(Moon);
export const PathIcon = outline(Route);
export const PencilSimpleIcon = outline(Pencil);
export const PlugsConnectedIcon = outline(Plug);
export const PlayIcon = outline(Play);
export const PlusIcon = outline(Plus);
export const QuestionIcon = outline(CircleQuestionMark);
export const QueueIcon = outline(Layers);
export const RecordIcon = outline(CircleDot);
export const RobotIcon = outline(Bot);
export const ShieldCheckIcon = outline(ShieldCheck);
export const ShieldWarningIcon = outline(ShieldAlert);
export const SidebarIcon = outline(PanelLeft);
export const SignOutIcon = outline(LogOut);
export const SunIcon = outline(Sun);
export const TagIcon = outline(Tag);
export const TerminalWindowIcon = outline(SquareTerminal);
export const TextAaIcon = outline(Type);
export const TrashIcon = outline(Trash2);
export const TreeStructureIcon = outline(Network);
export const UserCircleIcon = outline(CircleUserRound);
export const UserIcon = outline(UserRound);
export const UsersIcon = outline(UsersRound);
export const UsersThreeIcon = outline(UsersRound);
export const WarningCircleIcon = outline(CircleAlert, disc(<path d="M12 7.5v5M12 16.4v.1" />));
export const WarningIcon = outline(TriangleAlert);
export const XCircleIcon = outline(CircleX);
export const XIcon = outline(X);
