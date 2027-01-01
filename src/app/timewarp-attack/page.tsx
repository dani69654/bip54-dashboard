import { TopicArticle, topicMetadata } from "@/components/TopicArticle";
import { TimewarpDiagram } from "@/components/visuals/TimewarpDiagram";

const SLUG = "timewarp-attack";

export const metadata = topicMetadata(SLUG);

export default function Page() {
  return (
    <TopicArticle
      slug={SLUG}
      figure={{ afterSection: 1, node: <TimewarpDiagram /> }}
    />
  );
}
