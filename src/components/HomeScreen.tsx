interface HomeScreenProps {
  onStartOnline: () => void;
}

const previewLetters = [
  { value: "A", tone: "yellow" },
  { value: "B", tone: "red" },
  { value: "C", tone: "green" },
  { value: "Ñ", tone: "light" },
];

const roundSteps = [
  "Anfitrión crea sala",
  "Todos responden con la letra",
  "Alguien presiona STOP",
  "Se asignan 100, 50 o 0",
];

export default function HomeScreen({ onStartOnline }: HomeScreenProps) {
  return (
    <main className="home-screen">
      <section className="landing-game" aria-labelledby="landing-title">
        <div className="landing-game-card">
          <header className="landing-game-topline">
            <span className="landing-logo">STOP</span>
            <span className="landing-room-chip">Sala 482913</span>
          </header>

          <div className="landing-game-copy">
            <h1 id="landing-title">Juega Stop con tu grupo</h1>
            <p className="landing-lead">
              Responde rápido, bloquea la ronda y compara respuestas en segundos.
            </p>
          </div>

          <div className="landing-letter-strip" aria-label="Ejemplos de letras de ronda">
            {previewLetters.map((letter) => (
              <span className={`landing-letter-tile ${letter.tone}`} key={letter.value}>
                {letter.value}
              </span>
            ))}
          </div>

          <button className="primary-button oversized landing-start" type="button" onClick={onStartOnline}>
            Empezar
          </button>
        </div>

        <aside className="landing-flow-card" aria-label="Reglas del juego">
          <h2>Cómo fluye una ronda</h2>
          <ol>
            {roundSteps.map((step, index) => (
              <li key={step}>
                <span>{index + 1}</span>
                <strong>{step}</strong>
              </li>
            ))}
          </ol>
        </aside>

        <footer className="landing-credit">Desarrollado por Gerald Azofeifa</footer>
      </section>
    </main>
  );
}
