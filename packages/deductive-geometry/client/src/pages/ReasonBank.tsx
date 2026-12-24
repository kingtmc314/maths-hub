import Studio from "./Studio";
import { TOPICS } from "@/lib/topics";

export default function ReasonBank() {
  return <Studio slug={TOPICS[0].slug} initialTab="reasons" reasonsDefaultAll />;
}
