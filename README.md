# RentChain

Platformă descentralizată de închiriere NFT cu ERC-4907.

## Descriere

RentChain este o aplicație web3 care permite proprietarilor de NFT-uri să le închirieze altor utilizatori, fără să le piardă niciodată controlul asupra lor. Proiectul se bazează pe standardul **ERC-4907**, care adaugă unui NFT un rol temporar de „user", cu dată de expirare. După expirare, dreptul de utilizare se încheie automat, fără ca chiriașul să returneze ceva și fără garanții sau intermediari.

### Problema rezolvată

Închirierea clasică a unui NFT cere trimiterea lui către chiriaș și încredere că va fi returnat, sau o garanție blocată. Un NFT ERC-4907 rămâne în wallet-ul proprietarului, iar chiriașul primește doar dreptul de utilizare pe o perioadă limitată. Contractul inteligent stabilește plata, termenul și rambursarea.

## Funcționalități

- **Listare pentru închiriere:** proprietarul stabilește prețul pe zi și durata maximă.
- **Închiriere:** chiriașul plătește în ETH și primește rolul de user până la o dată stabilită.
- **Expirare automată:** la finalul perioadei, rolul de user dispare, fără nicio acțiune.
- **Renunțare anticipată:** chiriașul poate încheia mai devreme și primește înapoi timpul rămas, calculat pro-rata. Se taxează cel puțin o oră.
- **Încasări prin Withdrawal Pattern:** proprietarul își retrage banii printr-o funcție separată, nu prin transfer direct.
- **Taxă de platformă:** un procent din fiecare închiriere merge către platformă, retras tot prin Withdrawal Pattern.

## Arhitectura contractelor

- `RentableNFT`: NFT ERC-4907, construit peste ERC-721 din OpenZeppelin.
- `RentalMarket`: logica de listare, plată, renunțare și retragere.
- `RentMath`: librărie cu funcții `pure` pentru calculul prețului, rambursării și taxei.
- `IRentable`: interfață comună, implementată prin moștenire.

## Aplicația web

Front-end React cu **ethers.js** și MetaMask:

- conectare la wallet, afișarea adresei și a balanței;
- inițierea tranzacțiilor (listare, închiriere, renunțare, retragere);
- ascultarea evenimentelor (Observer Pattern) pentru actualizări live;
- estimarea costului de gaz și fixarea unei limite;
- tratarea stării tranzacțiilor și a erorilor.

## Tehnologii

Solidity, Hardhat, OpenZeppelin, Chai (teste), React, ethers.js, MetaMask, rețea locală Hardhat și testnet Sepolia.

## Cerințe acoperite

**Partea 1: smart-contracte**

- Obligatorii: mappings și address, events, modifiers, toate tipurile de funcții, transfer ETH, interacțiune între contracte, deploy pe rețeaua locală (Sepolia urmează).
- Opționale: standard ERC (4907), librării (OpenZeppelin, `RentMath`), OOP și pattern-uri (interfață, moștenire, Withdrawal Pattern), teste Hardhat.

**Partea 2: aplicație web3**

- Obligatorii: conectare cu ethers.js, afișarea contului și a balanței, tranzacții prin clase ethers.
- Opționale: tratarea events, analiza gas-cost, controlul stării tranzacțiilor.

## Rulare locală

Este necesar Node.js 22.13 sau mai nou.

```bash
npm install
npm run compile
npm test
```

### Deploy pe rețeaua locală

Într-un terminal pornești rețeaua și o lași deschisă. Comanda afișează conturile de test și cheile lor.

```bash
npm run node
```

În alt terminal publici contractele:

```bash
npm run deploy:local
```

Scriptul creează patru NFT-uri demo, listează trei dintre ele și salvează adresele în `deployments/localhost.json`. Contul 0 încasează taxa platformei, iar contul 1 deține NFT-urile.

Cheile conturilor de test sunt publice: se folosesc doar local, niciodată cu bani reali.

### Pornirea aplicației web

Cu rețeaua pornită și contractele publicate, într-un al treilea terminal:

```bash
npm --prefix frontend install
npm run web
```

Deschizi `http://localhost:5173` într-un browser cu MetaMask.

1. Apeși „Conectează portofelul”. Dacă ești pe altă rețea, apeși „Treci pe rețeaua locală”.
2. Imporți în MetaMask două conturi de test, cu cheile afișate de `npm run node`: contul 1 (proprietar) și contul 2 (chiriaș).
3. Dacă repornești rețeaua, rulezi din nou deploy-ul și ștergi în MetaMask datele de activitate ale conturilor de test (Setări, Avansat).

### Demonstrarea expirării

Închirierea minimă este de o zi. Pe rețeaua locală poți muta ceasul înainte, cu un număr de zile (implicit 1):

```bash
npm run skip-time -- 2
```

Aplicația arată expirarea în cel mult 15 secunde.

## Stadiu

În lucru.

- [x] Configurare Hardhat și OpenZeppelin
- [x] `RentableNFT` (ERC-4907) cu teste. Cât timp un NFT are un user activ, doar cel care l-a setat îl poate schimba, iar NFT-ul nu poate fi transferat.
- [x] `RentalMarket`, `RentMath` și `IRentable` cu teste
- [x] Script de deploy cu NFT-uri demo
- [x] Aplicația web: conectare, sold, tranzacții și mesaje de eroare
- [x] Evenimente live, estimarea gazului cu limită aleasă și stările tranzacțiilor
- [ ] Deploy pe Sepolia
