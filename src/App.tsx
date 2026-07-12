import { useState } from "react";
import { useApp } from "./ctx";
import { useT } from "./i18n";
import { IcHome, IcDumbbell, IcMeal, IcScale, IcChart, IcUser } from "./components/icons";
import Onboarding from "./pages/Onboarding";
import Home from "./pages/Home";
import Workouts from "./pages/Workouts";
import Meals from "./pages/Meals";
import Weight from "./pages/Weight";
import Stats from "./pages/Stats";
import Profile from "./pages/Profile";

export type Tab = "home" | "workouts" | "meals" | "weight" | "stats" | "profile";

export default function App() {
  const { profile, loaded } = useApp();
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("home");

  if (!loaded) return null;
  if (!profile?.onboarded) return <Onboarding />;

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: t.home, icon: <IcHome /> },
    { id: "workouts", label: t.workouts, icon: <IcDumbbell /> },
    { id: "meals", label: t.meals, icon: <IcMeal /> },
    { id: "weight", label: t.weight, icon: <IcScale /> },
    { id: "stats", label: t.stats, icon: <IcChart /> },
    { id: "profile", label: t.profile, icon: <IcUser /> },
  ];

  return (
    <div className="app">
      {tab === "home" && <Home goTo={setTab} />}
      {tab === "workouts" && <Workouts />}
      {tab === "meals" && <Meals />}
      {tab === "weight" && <Weight />}
      {tab === "stats" && <Stats />}
      {tab === "profile" && <Profile />}

      <nav className="bottom-nav">
        {tabs.map((x) => (
          <button key={x.id} className={tab === x.id ? "on" : ""} onClick={() => setTab(x.id)}>
            {x.icon}
            <span>{x.label}</span>
            <span className="dot" />
          </button>
        ))}
      </nav>
    </div>
  );
}
