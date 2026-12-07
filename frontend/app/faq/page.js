import FaqDirectory from "./FaqDirectory";
import { readPublicIndex } from "../../lib/publicContent";

export default async function FaqPage() {
  const data = await readPublicIndex("/content/faqs");
  return <FaqDirectory initialFaqs={data?.faqs} />;
}
