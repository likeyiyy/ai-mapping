import { WorkspaceClient } from "@/components/WorkspaceClient";

export default async function ChatTopicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WorkspaceClient topicId={id} />;
}
