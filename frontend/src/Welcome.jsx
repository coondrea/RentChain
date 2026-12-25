import ItemArt from "./ItemArt.jsx";

const STEPS = [
  {
    art: "Sabie",
    title: "Proprietarul listează obiectul",
    text: "Alege prețul pe zi și durata maximă. NFT-ul rămâne în portofelul lui.",
  },
  {
    art: "Scut",
    title: "Chiriașul plătește și îl folosește",
    text: "Primește dreptul de folosire pe loc. Dacă renunță mai devreme, primește înapoi banii pentru timpul rămas.",
  },
  {
    art: "Hartă",
    title: "Dreptul expiră singur",
    text: "La final nu e nimic de returnat. Proprietarul își retrage banii din contract.",
  },
];

/** Pagina de start, înainte de conectarea portofelului. */
export default function Welcome({ onConnect }) {
  return (
    <main className="welcome">
      <h2>Cum funcționează o închiriere</h2>
      <ol className="steps">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <ItemArt name={step.art} tokenId={index + 1} />
            <div>
              <h3>
                {index + 1}. {step.title}
              </h3>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <button onClick={onConnect}>Conectează portofelul</button>
      <p className="muted">Ai nevoie de extensia MetaMask în browser.</p>
    </main>
  );
}
