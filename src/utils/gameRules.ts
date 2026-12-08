export function getOrCreateUserId(): string {
  let id = sessionStorage.getItem('webrtc_dice_uid');
  if (!id) {
    id = 'u_' + Math.random().toString(36).substring(2, 10);
    sessionStorage.setItem('webrtc_dice_uid', id);
  }
  return id;
}

export function createDeck(): number[] {
  const deck: number[] = [];
  for (let num = 7; num >= 1; num--) {
    const count = 8 - num;
    for (let i = 0; i < count; i++) deck.push(num);
  }
  for (let i = 0; i < 7; i++) deck.push(-1);

  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function calculateBaseAnte(round: number): number {
  if (round <= 16) return Math.ceil(round / 2);
  return 8 + Math.ceil((round - 16) / 2) * 5;
}

export function rollD8(): number {
  return Math.floor(Math.random() * 8) + 5;
}