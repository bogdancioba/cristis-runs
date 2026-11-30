import { Chips, Page } from '../components/ui';
import { navigate } from '../router';
import { AchievementsTab } from './stats/AchievementsTab';
import { IntervalsTab } from './stats/IntervalsTab';
import { JourneyTab } from './stats/JourneyTab';
import { MonthTab } from './stats/MonthTab';
import { RecordsTab } from './stats/RecordsTab';
import { YearTab } from './stats/YearTab';

const TABS = [
  { value: 'luna', label: 'Lunar' },
  { value: 'an', label: 'Anual' },
  { value: 'recorduri', label: 'Recorduri' },
  { value: 'parcurs', label: 'Parcursul meu' },
  { value: 'intervale', label: 'Intervale' },
  { value: 'realizari', label: 'Realizări' },
] as const;

type Tab = (typeof TABS)[number]['value'];

const TITLES: Record<Tab, string> = {
  luna: 'Statistici lunare',
  an: 'Statistici anuale',
  recorduri: 'Recorduri personale',
  parcurs: 'Parcursul meu',
  intervale: 'Antrenamente cu intervale',
  realizari: 'Realizări și curiozități',
};

export function StatsScreen({ tab }: { tab: string }) {
  const t: Tab = (TABS.some((x) => x.value === tab) ? tab : 'luna') as Tab;
  return (
    <Page title={TITLES[t]}>
      <Chips<Tab> label="Secțiune" size="sm" scroll value={t} onChange={(v) => navigate(`/statistici/${v}`, { replace: true })} options={[...TABS]} />
      <div className="mt-2">
        {t === 'luna' ? <MonthTab /> : null}
        {t === 'an' ? <YearTab /> : null}
        {t === 'recorduri' ? <RecordsTab /> : null}
        {t === 'parcurs' ? <JourneyTab /> : null}
        {t === 'intervale' ? <IntervalsTab /> : null}
        {t === 'realizari' ? <AchievementsTab /> : null}
      </div>
    </Page>
  );
}
