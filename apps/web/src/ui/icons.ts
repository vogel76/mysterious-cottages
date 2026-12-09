/* The icon vocabulary of the site.

   Rules:
   - Phosphor (@phosphor-icons/react) is the only icon library, and this file
     is the only module allowed to import it. Everything else imports the
     semantic names below, so swapping the library or a glyph is a one-line
     change here and never a search across the code base. The one glyph
     Phosphor lacks, the elf, is drawn to its rules in @chatynkowo/theme
     (ELF_GLYPH) and goes through the library's own IconBase below, so it
     takes size, weight and colour like the rest.
   - Never use emoji or typographic symbols (arrows, crosses, ticks) as
     icons, in markup or in CSS `content`. scripts/check-conventions.mjs
     fails the build when one slips in.
   - Sizes come from `iconSize`, not from ad-hoc numbers.
   - Static HTML (legal pages) and the vanilla admin editor use the same
     glyphs through the SVG sprite generated from @phosphor-icons/core; the
     list of sprite icons lives in sprite-icons.json next to this file.

   The role names are the shared list in @chatynkowo/theme (SHARED_ICON_ROLES)
   plus the site-only ones (WEB_ICON_ROLES); the app's vocabulary exports the
   shared names on phosphor-react-native, and the `satisfies` check below
   fails the build when a role is missing. */
import {
  AppStoreLogo,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Bug,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  Crown,
  DeviceMobile,
  DownloadSimple,
  EnvelopeSimple,
  FacebookLogo,
  Footprints,
  GooglePlayLogo,
  GpsFix,
  HandHeart,
  HouseLine,
  IconBase,
  InstagramLogo,
  Key,
  LockKeyOpen,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  Minus,
  MoonStars,
  NavigationArrow,
  Pause,
  Play,
  Plus,
  QrCode,
  ShieldCheck,
  SignOut,
  SpeakerHigh,
  SpeakerSlash,
  TreeEvergreen,
  Trophy,
  UserCircle,
  X,
} from '@phosphor-icons/react'

import type { Icon, IconWeight } from '@phosphor-icons/react'
import { createElement, forwardRef, Fragment, type ReactElement } from 'react'
import { ELF_GLYPH } from '@chatynkowo/theme'
import { iconSize, type SharedIconRole, type WebIconRole } from '@chatynkowo/theme'

export type { Icon, IconProps, IconWeight } from '@phosphor-icons/react'
export { iconSize, type IconSize } from '@chatynkowo/theme'

/* ---------- Interface roles ---------- */
export const CloseIcon = X
export const BackIcon = ArrowLeft
export const ForwardIcon = ArrowRight
export const PreviousIcon = CaretLeft
export const NextIcon = CaretRight
export const ExpandIcon = CaretDown
export const CheckIcon = Check
export const PlayIcon = Play
export const PauseIcon = Pause
export const SoundOnIcon = SpeakerHigh
export const SoundOffIcon = SpeakerSlash
export const ZoomInIcon = Plus
export const ZoomOutIcon = Minus
export const ResetViewIcon = ArrowCounterClockwise
export const LocateIcon = GpsFix
export const SpinnerIcon = CircleNotch
export const SearchIcon = MagnifyingGlass
export const DownloadIcon = DownloadSimple
export const ReportIcon = Bug
export const MailIcon = EnvelopeSimple

/* ---------- Domain: the expedition ---------- */
export const CottageIcon = HouseLine
export const FoundIcon = CheckCircle
export const PinIcon = MapPin
export const NavigateIcon = NavigationArrow
export const AtlasIcon = MapTrifold
export const TrailIcon = Footprints
export const KeyIcon = Key
export const SealIcon = LockKeyOpen
export const QrIcon = QrCode
export const ShieldIcon = ShieldCheck

/* ---------- Domain: the Kronika and the lore ---------- */
export const ChronicleIcon = Crown
export const RewardIcon = Trophy
export const NotebookIcon = BookOpenText
export const StoryAudioIcon = SpeakerHigh
export const LoreIcon = MoonStars
export const CreedIcon = HandHeart
/* The elf's own glyph on Phosphor's base: the form duotone shades lies
   under the ink at the library's fixed opacity. */
const ELF_WEIGHTS = new Map<IconWeight, ReactElement>(
  (Object.keys(ELF_GLYPH) as IconWeight[]).map((weight) => {
    const { d, shade } = ELF_GLYPH[weight]
    return [weight, createElement(Fragment, null, shade ? createElement('path', { d: shade, opacity: 0.2 }) : null, createElement('path', { d }))]
  }),
)
export const ElfIcon: Icon = forwardRef((props, ref) => createElement(IconBase, { ref, ...props, weights: ELF_WEIGHTS }))
ElfIcon.displayName = 'ElfIcon'
export const ForestIcon = TreeEvergreen

/* ---------- Domain: the account ---------- */
export const ProfileIcon = UserCircle
export const SignOutIcon = SignOut

/* ---------- Brands ---------- */
export const InstagramIcon = InstagramLogo
export const FacebookIcon = FacebookLogo

/* ---------- Site-only roles (the invitation to install the app) ---------- */
export const AppIcon = DeviceMobile
export const GooglePlayIcon = GooglePlayLogo
export const AppStoreIcon = AppStoreLogo

/* ---------- Site-only roles (the report on the clipboard, the map's pan buttons) ---------- */
export const CopyIcon = Copy
export const PanUpIcon = CaretUp
export const PanDownIcon = CaretDown
export const PanLeftIcon = CaretLeft
export const PanRightIcon = CaretRight

/* The vocabulary as one object, checked against the shared roles: a
   missing role is a compile error. */
export const ICON_VOCABULARY = {
  CloseIcon, BackIcon, ForwardIcon, PreviousIcon, NextIcon, ExpandIcon, CheckIcon, PlayIcon, PauseIcon,
  SoundOnIcon, SoundOffIcon, ZoomInIcon, ZoomOutIcon, ResetViewIcon, LocateIcon, SpinnerIcon, SearchIcon, DownloadIcon,
  ReportIcon, MailIcon,
  CottageIcon, FoundIcon, PinIcon, NavigateIcon, AtlasIcon, TrailIcon, KeyIcon, SealIcon, QrIcon, ShieldIcon,
  ChronicleIcon, RewardIcon, NotebookIcon, StoryAudioIcon, LoreIcon, CreedIcon, ElfIcon, ForestIcon,
  ProfileIcon, SignOutIcon,
  InstagramIcon, FacebookIcon,
  AppIcon, GooglePlayIcon, AppStoreIcon,
  CopyIcon, PanUpIcon, PanDownIcon, PanLeftIcon, PanRightIcon,
} satisfies Record<SharedIconRole | WebIconRole, Icon>
