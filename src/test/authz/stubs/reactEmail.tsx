/**
 * Stub di `npm:@react-email/components` per i test: stessi componenti usati dai
 * template, resi con react-dom/server (che esce testo e attributi come React Email).
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

type P = Record<string, unknown> & { children?: React.ReactNode };
const tag = (name: string) => ({ children, ...rest }: P) =>
  React.createElement(name, rest as Record<string, unknown>, children);

export const Html = tag("html");
export const Head = tag("head");
export const Body = tag("body");
export const Container = tag("div");
export const Section = tag("div");
export const Heading = tag("h1");
export const Text = tag("p");
export const Link = tag("a");
export const Button = tag("a");
export const Hr = tag("hr");
export const Img = tag("img");
export const Preview = tag("div");

export async function renderAsync(element: React.ReactElement, options?: { plainText?: boolean }): Promise<string> {
  const html = renderToStaticMarkup(element);
  return options?.plainText ? html.replace(/<[^>]+>/g, "") : html;
}
