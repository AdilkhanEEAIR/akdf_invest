import { LetterRegisterView } from "./letter-register-view";

export function AnalystLettersPage() {
  return <LetterRegisterView area="analyst" />;
}

export function BoardLettersPage() {
  return <LetterRegisterView area="board" />;
}

export function AdminLettersPage() {
  return <LetterRegisterView area="admin" />;
}
