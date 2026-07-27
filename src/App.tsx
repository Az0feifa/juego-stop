import { useState } from "react";
import HomeScreen from "./components/HomeScreen";
import OnlineGame from "./components/OnlineGame";
import BackgroundMusic from "./components/BackgroundMusic";

export default function App() {
  const [isOnlineMode, setIsOnlineMode] = useState(false);

  return (
    <>
      {isOnlineMode ? (
        <OnlineGame onBackHome={() => setIsOnlineMode(false)} />
      ) : (
        <HomeScreen onStartOnline={() => setIsOnlineMode(true)} />
      )}
      <BackgroundMusic />
    </>
  );
}
