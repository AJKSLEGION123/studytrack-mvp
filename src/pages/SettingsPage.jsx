import { useEffect } from "react";
import { HoursStepper } from "../components/HoursStepper.jsx";
import { PageHeader } from "../components/PageHeader.jsx";
import { DataSection } from "../components/settings/DataSection.jsx";
import { ProfileSection } from "../components/settings/ProfileSection.jsx";
import { RemindersSection } from "../components/settings/RemindersSection.jsx";
import { Section } from "../components/settings/Section.jsx";
import { SecuritySection } from "../components/settings/SecuritySection.jsx";
import { Link } from "../hooks/useRoute.jsx";
import { useTitle } from "../hooks/useTitle.js";
import { usePlanner } from "../state/planner.jsx";
import { useSession } from "../state/session.jsx";

function GuestSections() {
  const { settings, setDailyHours } = usePlanner();
  return (
    <>
      <Section title="Аккаунт" text="Бесплатно, нужны только email и пароль.">
        <p>
          С аккаунтом задания видны и на телефоне, и на компьютере, приходят напоминания, работают ссылки для группы и подписка на
          календарь.
        </p>
        <div className="button-row">
          <Link href="/register" className="btn btn-primary">
            Создать аккаунт
          </Link>
          <Link href="/login" className="btn btn-secondary">
            Войти
          </Link>
        </div>
      </Section>
      <Section title="Учёба" text="Сколько часов в день вы готовы заниматься. По ним строится план.">
        <HoursStepper label="Часов учёбы в день" value={settings.dailyHours} onChange={setDailyHours} />
      </Section>
    </>
  );
}

export function SettingsPage() {
  useTitle("Настройки");
  const { user, isExpired } = useSession();
  const isSignedIn = Boolean(user) && !isExpired;
  useEffect(() => {
    if (location.hash === "#data") document.getElementById("data").scrollIntoView();
  }, []);

  return (
    <>
      <PageHeader title="Настройки" />
      {!user && <GuestSections />}
      {isSignedIn && (
        <>
          <ProfileSection key={user.id} />
          <RemindersSection />
        </>
      )}
      <DataSection />
      {isSignedIn && <SecuritySection />}
      <p className="muted small">
        <Link href="/about">О StudyTrack</Link> · <Link href="/privacy">Какие данные хранятся</Link>
      </p>
    </>
  );
}
