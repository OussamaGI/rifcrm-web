import type { SvgIconProps } from '@mui/material';
import PersonSearchOutlined from '@mui/icons-material/PersonSearchOutlined';
import ContactsOutlined from '@mui/icons-material/ContactsOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import TrendingUp from '@mui/icons-material/TrendingUp';
import TaskAlt from '@mui/icons-material/TaskAlt';
import EventOutlined from '@mui/icons-material/EventOutlined';
import FolderOutlined from '@mui/icons-material/FolderOutlined';
import WorkOutlined from '@mui/icons-material/WorkOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import ShoppingCartOutlined from '@mui/icons-material/ShoppingCartOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import BuildOutlined from '@mui/icons-material/BuildOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import StarBorderOutlined from '@mui/icons-material/StarBorderOutlined';
import FlagOutlined from '@mui/icons-material/FlagOutlined';

/** Icon names accepted by the API (keep in sync with MODULE_ICONS in rifcrm-api builder.service.ts). */
export const MODULE_ICONS: Record<string, React.ComponentType<SvgIconProps>> = {
  folder: FolderOutlined,
  person_search: PersonSearchOutlined,
  contacts: ContactsOutlined,
  business: BusinessOutlined,
  trending_up: TrendingUp,
  task_alt: TaskAlt,
  event: EventOutlined,
  work: WorkOutlined,
  inventory: Inventory2Outlined,
  shopping_cart: ShoppingCartOutlined,
  receipt: ReceiptLongOutlined,
  support: SupportAgentOutlined,
  campaign: CampaignOutlined,
  school: SchoolOutlined,
  home: HomeOutlined,
  local_shipping: LocalShippingOutlined,
  build: BuildOutlined,
  description: DescriptionOutlined,
  star: StarBorderOutlined,
  flag: FlagOutlined,
};

/** Icon for a module's `icon` name; unknown names fall back to a folder. */
export function ModuleIcon({ name, ...props }: { name: string } & SvgIconProps) {
  const Icon = MODULE_ICONS[name] ?? FolderOutlined;
  return <Icon {...props} />;
}
