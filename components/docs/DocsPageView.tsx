import { Suspense } from "react";
import {
  apiReferenceClientLoader,
  docsClientLoader,
  type SerializedDocPageData,
} from "@/components/docs/DocsClients";

export function DocsPageView({ data }: { data: SerializedDocPageData }) {
  const Content = docsClientLoader.getComponent(data.path);
  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}

export function ApiReferencePageView({
  data,
}: {
  data: SerializedDocPageData;
}) {
  const Content = apiReferenceClientLoader.getComponent(data.path);
  return (
    <Suspense>
      <Content {...data} />
    </Suspense>
  );
}
