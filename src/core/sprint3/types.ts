import type { LogicalDate } from '../types';
import type {
  CalendarCategoryKey,
  UnifiedCalendarItemInput,
} from './calendar';
import type {
  InaraAreaKey,
  InaraTaskPriority,
  InaraTaskRecurrence,
  InaraTaskStatus,
  ShoppingCategoryKey,
} from './inara';

export interface HouseholdMemberDto {
  id: string;
  username: string;
  displayName: string;
  role: string;
}

export interface InaraTaskDto {
  id: string;
  title: string;
  description: string;
  area: InaraAreaKey;
  status: InaraTaskStatus;
  priority: InaraTaskPriority;
  dueDate: string | null;
  recurrence: InaraTaskRecurrence;
  assignedToUserId: string | null;
  assignedToName: string | null;
  createdByUserId: string;
  completedByUserId: string | null;
  completedAt: string | null;
  habitEventId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InaraShoppingItemDto {
  id: string;
  name: string;
  category: ShoppingCategoryKey;
  quantity: string;
  isChecked: boolean;
  isRecurring: boolean;
  addedByUserId: string;
  checkedByUserId: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface InaraNoteDto {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  authorUserId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface InaraOverviewResponse {
  ok: true;
  logicalToday: LogicalDate;
  currentUserId: string;
  members: HouseholdMemberDto[];
  tasks: InaraTaskDto[];
  shoppingItems: InaraShoppingItemDto[];
  notes: InaraNoteDto[];
}

export interface CalendarEventDto {
  id: string;
  title: string;
  eventDate: LogicalDate;
  startTime: string | null;
  category: CalendarCategoryKey;
  notes: string;
  isHousehold: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarMonthResponse {
  ok: true;
  month: string;
  logicalToday: LogicalDate;
  items: UnifiedCalendarItemInput[];
  dayStatusMap?: Record<string, 'ideal' | 'floor'>;
}
