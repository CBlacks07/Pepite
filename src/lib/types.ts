export type Frequency = 'daily' | 'weekly' | 'monthly' | 'days';
export type ContribStatus = 'due' | 'sent' | 'paid';
export type CircleStatus = 'forming' | 'active' | 'completed';
export type Method = 'mobile_money' | 'bank_transfer' | 'cash';

export type User = { id: string; displayName: string | null; isAdmin: boolean };

export type TodoItem =
  | { kind: 'pay'; late: boolean; circleId: string; circle: string; amount: number; roundId: string; dueOn: string; beneficiary: string }
  | { kind: 'validate'; circleId: string; circle: string; count: number }
  | { kind: 'draw'; circleId: string; circle: string }
  | {
      kind: 'invite';
      circleId: string;
      circle: string;
      missing: number;
      inviteCode: string;
      amount: number;
      frequency: Frequency;
      periodDays: number | null;
      size: number;
    };

export type HomeData = {
  todo: TodoItem[];
  /** Code de secours remplacé par l'équipe Pépite, pas encore confirmé par le membre. */
  recoveryResetAt: string | null;
  user: { id: string; displayName: string };
  year: number;
  saved: number;
  nextTurn: { circleId: string; circleName: string; pot: number; dueOn: string } | null;
  tickets: { count: number; max: number; drawOn: string };
  circles: {
    id: string;
    name: string;
    amount: number;
    frequency: Frequency;
    periodDays: number | null;
    size: number;
    members: number;
    status: CircleStatus;
    startsOn: string | null;
    currentNumber: number | null;
    currentDue: string | null;
    iReceive: boolean | null;
    myStatus: ContribStatus | null;
    currentRoundId: string | null;
    beneficiary: string | null;
    /** Reçus à valider, quand c'est mon tour de recevoir. */
    toValidate: number;
  }[];
  feed: {
    kind: 'joined' | 'order_drawn' | 'contribution_sent' | 'contribution_validated';
    amount: number | null;
    createdAt: string;
    circle: string;
    actor: string | null;
    target: string | null;
    actorIsMe: boolean;
    targetIsMe: boolean;
  }[];
  reminders: { id: string; message: string; createdAt: string; fromName: string; circle: string; circleId: string }[];
};

export type CircleData = {
  me: string;
  circle: {
    id: string;
    name: string;
    amount: number;
    currency: 'XOF';
    frequency: Frequency;
    periodDays: number | null;
    size: number;
    status: CircleStatus;
    newMembersLast: boolean;
    depositRequired: boolean;
    verifiedOnly: boolean;
    inviteCode: string;
    drawSeed: string | null;
    drawnAt: string | null;
    startsOn: string | null;
    createdBy: string;
    isOrganizer: boolean;
  };
  members: {
    id: string;
    name: string;
    role: 'organizer' | 'member';
    position: number | null;
    isNew: boolean;
    verified: boolean;
  }[];
  rounds: { id: string; number: number; beneficiaryId: string; dueOn: string }[];
  current: {
    roundId: string;
    number: number;
    beneficiaryId: string;
    dueOn: string;
    contributions: {
      memberId: string;
      status: ContribStatus;
      method: Method | null;
      reference: string | null;
      sentAt: string | null;
    }[];
    remindedIds: string[];
  } | null;
  late: {
    roundId: string;
    number: number;
    memberId: string;
    beneficiaryId: string;
    dueOn: string;
    status: ContribStatus;
    method: Method | null;
    reference: string | null;
    sentAt: string | null;
  }[];
};

export type TicketsData = {
  drawOn: string;
  inPlay: number;
  max: number;
  tickets: { number: number; source: "on_time" | "loyalty" | "invite" | "free_entry"; detail: string | null; createdAt: string }[];
  nextDue: { circle: string; dueOn: string; amount: number; beneficiary: string } | null;
  sponsor: string | null;
  prizes: { label: string; value: number; quantity: number }[];
  lastDraw: {
    drawOn: string;
    ticketsCount: number | null;
    winners: number;
    sponsor: string | null;
    myWins: { number: number; label: string; value: number; delivered: boolean }[];
    seed: string | null;
    results: { number: number; label: string; value: number; mine: boolean }[];
  } | null;
};

export type MonthState = 'ontime' | 'late' | 'none' | 'current' | 'future';

export type ProfileData = {
  user: { id: string; displayName: string; whatsapp: string | null };
  memberSince: string;
  score: number | null;
  parts: { punctuality: number; seniority: number; completed: number };
  stats: { streak: number; completed: number; invited: number; payments: number; onTime: number };
  history: { year: number; months: MonthState[] }[];
};

export type HistoryData = {
  paid: {
    id: string;
    circleId: string;
    circle: string;
    amount: number;
    number: number;
    dueOn: string;
    beneficiary: string;
    status: ContribStatus;
    method: Method | null;
    reference: string | null;
    sentAt: string | null;
    validatedAt: string | null;
  }[];
  received: { id: string; circleId: string; circle: string; number: number; dueOn: string; pot: number; collected: number; complete: boolean }[];
  wins: { id: string; drawOn: string; number: number; label: string; value: number; delivered: boolean }[];
};
