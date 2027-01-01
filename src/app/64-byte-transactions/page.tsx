import { TopicArticle, topicMetadata } from "@/components/TopicArticle";
import { MerkleTreeFigure } from "@/components/visuals/MerkleTreeFigure";

const SLUG = "64-byte-transactions";

export const metadata = topicMetadata(SLUG);

export default function Page() {
  return (
    <TopicArticle
      slug={SLUG}
      figure={{ afterSection: 1, node: <MerkleTreeFigure /> }}
    />
  );
}
