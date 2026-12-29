import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { ComponentProps } from "react";
import { SchemeUriBlock } from "@/components/docs/SchemeUriBlock";
import { SchemeUriBuilder } from "@/components/docs/SchemeUriBuilder";

function MdxImage({ alt = "", ...props }: ComponentProps<"img">) {
  return (
    <img
      {...props}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={props.className ?? "max-w-full h-auto rounded-lg"}
    />
  );
}

export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    img: MdxImage,
    SchemeUriBuilder,
    SchemeUriBlock,
    ...components,
  };
}
