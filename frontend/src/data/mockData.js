/* Realistic starter data for frontend testing before connecting FastAPI + SQLite */

export const PROFILES = [
  {
    id: "older_adult",
    initials: "AM",
    name: "Asha Mehta",
    roleLabel: "Older Adult",
    subtitle: "Ask for help, check medical history & trusted people",
    phone: "+91 98201 11223",
  },
  {
    id: "family",
    initials: "RM",
    name: "Rohan Mehta",
    roleLabel: "Family Member",
    subtitle: "Review requests, assign caregivers & get alerts",
    phone: "+91 98201 44556",
  },
  {
    id: "caregiver",
    initials: "PS",
    name: "Priya Sharma",
    roleLabel: "Caregiver",
    subtitle: "Accept assigned tasks & mark them finished",
    phone: "+91 98201 77889",
  },
];

export const MEDICAL_PROFILE = {
  patientName: "Asha Mehta",
  age: 72,
  bloodGroup: "O+",
  weight: "58 kg",
  primaryDoctor: "Dr. Arvind Kulkarni",
  clinicName: "City Heart & Medicine Clinic",
  doctorPhone: "+91 22 2640 1122",
  allergies: ["Penicillin (severe rash)", "Sulfa tablets"],
  conditions: [
    {
      name: "High Blood Pressure",
      since: "2018",
      note: "Check morning reading before walking.",
    },
    {
      name: "Type 2 Diabetes",
      since: "2020",
      note: "Keep glucose biscuits handy while travelling.",
    },
    {
      name: "Mild Knee Arthritis",
      since: "2022",
      note: "Needs support getting into auto-rickshaws.",
    },
  ],
  medicines: [
    {
      name: "Telmisartan 40 mg",
      schedule: "Morning · After breakfast",
      purpose: "Blood pressure",
    },
    {
      name: "Metformin 500 mg",
      schedule: "Morning & Night · With meals",
      purpose: "Blood sugar",
    },
    {
      name: "Calcium + Vitamin D3",
      schedule: "Afternoon · After lunch",
      purpose: "Bone & joint support",
    },
  ],
  recentVisits: [
    {
      date: "14 Nov 2026",
      place: "City Hospital — Cardiology",
      summary: "Routine check-up. Blood pressure stable. Next review in 6 weeks.",
    },
    {
      date: "02 Oct 2026",
      place: "Dr. Kulkarni's Clinic",
      summary: "Blood sugar lab report reviewed (HbA1c 6.8%). Continue current dose.",
    },
  ],
};

export const INITIAL_AUTHORISED_PEOPLE = [
  {
    id: "p1",
    initials: "RM",
    name: "Rohan Mehta",
    relation: "Son",
    role: "Primary Family Member",
    phone: "+91 98201 44556",
    permissions: "Gets all help requests first, can assign caregivers, and receives urgent alerts.",
    primary: true,
  },
  {
    id: "p2",
    initials: "NS",
    name: "Neha Mehta",
    relation: "Daughter",
    role: "Family Member (Backup)",
    phone: "+91 98201 55667",
    permissions: "Gets alerts if Rohan does not respond in time and can view medical summary.",
    primary: false,
  },
  {
    id: "p3",
    initials: "PS",
    name: "Priya Sharma",
    relation: "Home Caregiver",
    role: "Authorised Caregiver",
    phone: "+91 98201 77889",
    permissions: "Can accept help requests, escort you to visits, and mark tasks completed.",
    primary: false,
  },
  {
    id: "p4",
    initials: "VK",
    name: "Vikram Nair",
    relation: "Trusted Neighbour",
    role: "Backup Helper",
    phone: "+91 98201 99001",
    permissions: "Contacted only for urgent escalation if family and caregiver are unreachable.",
    primary: false,
  },
];

export const INITIAL_REQUESTS = [
  {
    id: "req-101",
    category: "Medicines",
    title: "Evening medicine pickup from Apollo Pharmacy",
    details: "Pick up Metformin 500 mg strip before 7:00 PM.",
    destination: "Apollo Pharmacy, Linking Road",
    preferredTime: "Today, 6:00 PM",
    urgency: "Normal",
    status: "accepted",
    assignedTo: "Priya Sharma",
    createdAt: "Today, 11:20 AM",
    statusNote: "Priya accepted this request and will pick it up at 5:45 PM.",
  },
  {
    id: "req-102",
    category: "Check-in",
    title: "Morning walk & blood pressure reading",
    details: "Checked BP at home (124/80).",
    destination: "Home",
    preferredTime: "Today, 8:30 AM",
    urgency: "Normal",
    status: "completed",
    assignedTo: "Rohan Mehta",
    createdAt: "Today, 8:15 AM",
    statusNote: "Completed by Rohan Mehta at 8:42 AM.",
  },
];
