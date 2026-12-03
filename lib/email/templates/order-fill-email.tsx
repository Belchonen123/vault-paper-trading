import * as React from "react";
import { Body, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";

export function OrderFillEmail({ title, body }: { title: string; body: string }) {
  return (
    <Html>
      <Head />
      <Preview>{title}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.kicker}>Vault order fill</Text>
          <Heading style={styles.heading}>{title}</Heading>
          <Section style={styles.panel}>
            <Text style={styles.text}>{body}</Text>
          </Section>
          <Text style={styles.footer}>This is a paper-trading notification from Vault.</Text>
        </Container>
      </Body>
    </Html>
  );
}

const styles = {
  body: { backgroundColor: "#0A0A0A", color: "#ffffff", fontFamily: "Inter, Arial, sans-serif" },
  container: { margin: "0 auto", padding: "32px 20px", maxWidth: "560px" },
  kicker: { color: "#00C805", fontSize: "12px", textTransform: "uppercase" as const, letterSpacing: "2px" },
  heading: { color: "#ffffff", fontSize: "28px", lineHeight: "34px" },
  panel: { backgroundColor: "#1A1A1A", border: "1px solid #2A2A2A", borderRadius: "8px", padding: "18px" },
  text: { color: "#D1D5DB", fontSize: "16px", lineHeight: "24px" },
  footer: { color: "#9CA3AF", fontSize: "12px" },
};
