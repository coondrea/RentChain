// Transformă erorile din portofel și din contracte în mesaje de înțeles.
const CONTRACT_ERRORS = {
  InvalidPrice: "Prețul trebuie să fie mai mare decât zero.",
  InvalidDuration: "Numărul de zile nu este permis.",
  NotListed: "Obiectul nu mai este listat.",
  CannotRentOwnItem: "Nu îți poți închiria propriul obiect.",
  WrongPayment: "Prețul s-a schimbat. Reîncarcă pagina și încearcă din nou.",
  AlreadyRented: "Obiectul este deja închiriat.",
  TokenIsRented: "Obiectul este folosit acum de altcineva.",
  NotActiveRenter: "Închirierea nu mai este activă sau nu îți aparține.",
  RentalStillActive: "Închirierea nu a expirat încă.",
  NoRental: "Nu există o închiriere de încheiat.",
  NothingToWithdraw: "Nu ai bani de retras.",
  NotCurrentUser: "Doar user-ul curent poate folosi obiectul.",
  NotTokenOwner: "Doar proprietarul poate face asta.",
  MarketNotApproved: "Piața nu are aprobare pentru acest obiect.",
  ERC721InsufficientApproval: "Piața nu mai are aprobare de la proprietar.",
};

export function describeError(error, contracts = []) {
  if (error.code === "ACTION_REJECTED" || error.code === 4001) {
    return "Ai respins cererea în portofel.";
  }
  if (error.code === "INSUFFICIENT_FUNDS") return "Nu ai destul ETH pentru tranzacție.";
  if (error.code === "INVALID_ARGUMENT") return "Valoare nevalidă. Verifică ce ai scris.";
  if (error.code === "TRANSACTION_REPLACED") return "Tranzacția a fost anulată din portofel.";

  const details = [error.message, error.error?.message, error.info?.error?.message].join(" ");
  if (/out of gas|ran out of gas|requires at least|intrinsic gas too low/i.test(details)) {
    return "Limita de gaz e prea mică pentru această tranzacție.";
  }

  // Erorile custom vin ca date binare; le decodăm cu ABI-ul contractelor.
  if (typeof error.data === "string") {
    for (const contract of contracts) {
      const parsed = contract?.interface.parseError(error.data);
      if (parsed) return CONTRACT_ERRORS[parsed.name] ?? parsed.name;
    }
  }
  if (error.receipt?.status === 0) return "Tranzacția a intrat într-un bloc, dar a eșuat.";
  return error.shortMessage ?? error.message;
}
