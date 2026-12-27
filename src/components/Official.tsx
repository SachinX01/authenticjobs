import type { ReactNode } from "react";
export const portal = "https://cybercrime.gov.in/";
export const repository = portal + "Webform/suspect_search_repository.aspx";
export const websites = portal + "Webform/suspect_search_websites.aspx";
export const report = portal + "Webform/cyber_suspect.aspx";
export function permitted(url: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      [
        "www.tcs.com",
        "www.wipro.com",
        "careers.wipro.com",
        "www.infosys.com",
        "cybercrime.gov.in",
        "www.ncs.gov.in",
        "www.hcltech.com",
        "careers.techmahindra.com",
        "www.capgemini.com",
        "www.accenture.com",
        "careers.cognizant.com",
        "www.ibm.com",
        "www.deloitte.com",
        "www.pwc.in",
        "kpmg.com",
        "www.amazon.jobs",
        "careers.adityabirla.com",
        "www.ril.com",
        "www.larsentoubro.com",
        "www.mahindra.com",
        "www.tatasteel.com",
        "www.drreddys.com",
        "careers.drreddys.com",
        "www.cipla.com",
        "careers.cipla.com",
        "www.marutisuzuki.com",
        "sunpharma.com",
        "www.hindalco.com",
        "www.ultratechcement.com",
        "careers.jio.com",
        "myaadhaar.uidai.gov.in",
        "www.rbi.org.in",
      ].includes(u.hostname)
    );
  } catch {
    return false;
  }
}
export function Official({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  if (!permitted(href)) return <span>Official link unavailable</span>;
  return (
    <a target="_blank" rel="noopener noreferrer" href={href}>
      {children} ↗
    </a>
  );
}
