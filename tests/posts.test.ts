import { readPost } from "../src/domain/scan";
import { describe, expect, it } from "vitest";
import { extractDetails } from "../src/domain/report";
import { extract } from "../src/domain/scan";

// Layouts taken from real posts, with people's names, emails and links replaced.
const read = (text: string) => {
  const fields = extract(text);
  const details = extractDetails(text);
  return {
    company: fields.Company[0] ?? "",
    role: details.role,
    city: details.city,
    recruiter: fields.Recruiter[0] ?? "",
  };
};

const posts: [string, string, { company?: string; role?: string; city?: string; recruiter?: string }][] = [
  [
    "headline with 'Hiring at'",
    "We\u2019re Hiring at thinKitchen\u00ae\n\nWe are looking for a Shopify Developer & Website Maintenance Executive to join our team in Mumbai.\n\nLocation: Mumbai\nThe role will involve managing our website.\nShare your resume at hr@example.com\n#hiring #thinkitchen",
    { company: "thinKitchen", role: "Shopify Developer & Website Maintenance Executive", city: "Mumbai" },
  ],
  [
    "legal name in brackets",
    "We\u2019re Xpressbees (BusyBees Logistics Solutions Pvt. Ltd.) Hiring | #LastMile-Operation\n\nLocation - Mumbai\n\nRole: Branch Incharge (Associate Executive/Executive)\nFill the form: https://lnkd.in/example",
    { company: "Xpressbees", role: "Branch Incharge (Associate Executive/Executive)", city: "Mumbai" },
  ],
  [
    "role - company headline",
    "Now Hiring | Sales Professional - Schindler India\n\nAt Schindler India, we are shaping urban mobility. We're looking for a results-driven #SalesProfessional.\n\ud83d\udccd- Mumbai & Navi Mumbai\nBe part of Schindler India.\n#SchindlerIndia",
    { company: "Schindler India", role: "Sales Professional", city: "Mumbai" },
  ],
  [
    "company name containing 'of'",
    "We're hiring Supply Chain Head at House of Biryan (HOB), and I'd love to meet this person.\n\nAs House of Biryan grows, we want a proper function.\n\ud83d\udccd Mumbai | On-site | Full-time",
    { company: "House of Biryan", role: "Supply Chain Head", city: "Mumbai" },
  ],
  [
    "pipe headline with a dash inside the role",
    "\ud83d\ude80 Snapmint is Hiring | SDE III \u2013 Backend |\ud83d\udccd Mumbai (On-site)\n\nExperience with Node.js and backend systems.\n#Backend #Snapmint",
    { company: "Snapmint", role: "SDE III \u2013 Backend", city: "Mumbai" },
  ],
  [
    "job page header",
    "Senior Data Analyst\nMeesho \u00b7 Bengaluru, Karnataka, India (Hybrid)\n\nAbout the job\nYou will build dashboards.",
    { company: "Meesho", role: "Senior Data Analyst", city: "Bengaluru" },
  ],
  [
    "About Us section",
    "About Us\nRazorpay is a fintech company.\n\nJob Title - Product Designer",
    { company: "Razorpay", role: "Product Designer" },
  ],
  [
    "pipe-separated listing",
    "HIRING | Business Development Executive | TechNova Solutions | Noida | Freshers | 3.5 LPA",
    { company: "TechNova Solutions", role: "Business Development Executive", city: "Noida" },
  ],
  [
    "emoji labels",
    "\ud83d\udce2 Company Name : Bluepeak Labs\n\ud83d\udcbc Job Role : QA Intern",
    { company: "Bluepeak Labs", role: "QA Intern" },
  ],
  [
    "bold labels",
    "**Position:** Marketing Associate\n**Organisation:** Kettle & Co",
    { company: "Kettle & Co", role: "Marketing Associate" },
  ],
  [
    "recruiter introduction",
    "Hi, I am Priya from TalentBridge. Our client needs an HR Executive in Mumbai.",
    { company: "TalentBridge", role: "HR Executive", recruiter: "Priya" },
  ],
  [
    "chat message",
    "Dear candidate u r selected for data entry job in amazon. contact hr 9876543210",
    { company: "Amazon India", role: "data entry", recruiter: "" },
  ],
  [
    "Hinglish",
    "Urgent requirement! Flipkart me delivery boy chahiye, Delhi.",
    { company: "Flipkart", role: "delivery boy" },
  ],
];

describe("reading fields from varied job posts", () => {
  it.each(posts)("%s", (_name, text, expected) => {
    expect(read(text)).toMatchObject(expected);
  });

  it("does not read technology names as a company or link", () => {
    const fields = extract("We are looking for a Java Developer. Skills: Node.js, ASP.NET.");
    expect(fields.URL).toEqual([]);
    expect(fields.Company).toEqual([]);
  });

  it("leaves fields blank when nothing clearly matches", () => {
    expect(read("About the job\nWe want curious people to help us grow.")).toMatchObject({ company: "", role: "" });
  });
});

it("reads a registered company name written on its own line", () => {
  const post = "WE ARE HIRING | SALES EXECUTIVES\n\nRITHVIKA GOLD PVT LTD\n\nPosition: Sales Executive\nLocation: Master Canteen, Bhubaneswar";
  expect(readPost(post).company).toBe("RITHVIKA GOLD PVT LTD");
  expect(readPost("Hiring: Analyst\nSri Lakshmi Venkateswara Agro Food Products and Trading Private Limited\nPune").company)
    .toBe("Sri Lakshmi Venkateswara Agro Food Products and Trading Private Limited");
});
