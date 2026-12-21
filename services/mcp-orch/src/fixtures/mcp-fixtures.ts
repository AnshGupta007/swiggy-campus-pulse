import { CAMPUS_SITE_COORDS } from "@campus-pulse/contracts";

export interface McpSquadMemberFixture {
  userId: string;
  name: string;
  hostelId: string;
  dineCashBalanceInr: number;
  ordersCompleted: number;
}

export const DEFAULT_SQUAD_FIXTURES: McpSquadMemberFixture[] = [
  {
    userId: "STU-101",
    name: "Aarav Mehta",
    hostelId: "SITE-HOSTEL-B",
    dineCashBalanceInr: 40,
    ordersCompleted: 4,
  },
  {
    userId: "STU-102",
    name: "Priya Nair",
    hostelId: "SITE-HOSTEL-B",
    dineCashBalanceInr: 40,
    ordersCompleted: 4,
  },
  {
    userId: "STU-103",
    name: "Kabir Verma",
    hostelId: "SITE-HOSTEL-B",
    dineCashBalanceInr: 40,
    ordersCompleted: 4,
  },
  {
    userId: "STU-104",
    name: "Meera Iyer",
    hostelId: "SITE-HOSTEL-B",
    dineCashBalanceInr: 40,
    ordersCompleted: 4,
  },
];

export interface FoodAddressFixture {
  addressId: string;
  label: string;
  addressLine: string;
  siteId: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export const MOCK_FOOD_ADDRESSES: FoodAddressFixture[] = [
  {
    addressId: "ADDR-RACK-B-01",
    label: "Block B Gate Rack",
    addressLine: "Thermal Drop-Rack RACK-B-01, Block B Main Gate",
    siteId: "SITE-HOSTEL-B",
    lat: CAMPUS_SITE_COORDS["SITE-HOSTEL-B"]?.lat ?? 12.9716,
    lng: CAMPUS_SITE_COORDS["SITE-HOSTEL-B"]?.lng ?? 77.5946,
    isDefault: true,
  },
  {
    addressId: "ADDR-RACK-A-01",
    label: "Block A North Hostel",
    addressLine: "Thermal Drop-Rack RACK-A-01, Block A North Hostel",
    siteId: "SITE-HOSTEL-A",
    lat: CAMPUS_SITE_COORDS["SITE-HOSTEL-A"]?.lat ?? 12.9731,
    lng: CAMPUS_SITE_COORDS["SITE-HOSTEL-A"]?.lng ?? 77.5958,
    isDefault: false,
  },
  {
    addressId: "ADDR-RACK-PG-01",
    label: "North Campus PG Hub",
    addressLine: "Thermal Drop-Rack RACK-PG-01, North Campus PG Hub",
    siteId: "SITE-PG-NORTH",
    lat: CAMPUS_SITE_COORDS["SITE-PG-NORTH"]?.lat ?? 12.9765,
    lng: CAMPUS_SITE_COORDS["SITE-PG-NORTH"]?.lng ?? 77.5982,
    isDefault: false,
  },
];

export interface FoodMenuItemFixture {
  itemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  priceInr: number;
  category: string;
  isVeg: boolean;
  eatRightScore: number;
  inStock: boolean;
  keywords: string[];
}

export interface FoodRestaurantFixture {
  restaurantId: string;
  name: string;
  cuisines: string[];
  rating: number;
  etaMinutes: number;
  availabilityStatus: "OPEN" | "CLOSED";
  isEatRightPartner: boolean;
  distanceKm: number;
  menu: FoodMenuItemFixture[];
}

export const MOCK_FOOD_RESTAURANTS: FoodRestaurantFixture[] = [
  {
    restaurantId: "REST-EATRIGHT-01",
    name: "EatRight Campus Kitchen",
    cuisines: ["Healthy", "Rolls", "Biryani", "Bowls"],
    rating: 4.5,
    etaMinutes: 20,
    availabilityStatus: "OPEN",
    isEatRightPartner: true,
    distanceKm: 1.2,
    menu: [
      {
        itemId: "ITEM-ER-02",
        restaurantId: "REST-EATRIGHT-01",
        restaurantName: "EatRight Campus Kitchen",
        name: "EatRight Paneer Roll",
        priceInr: 160,
        category: "Rolls",
        isVeg: true,
        eatRightScore: 90,
        inStock: true,
        keywords: ["eatright", "paneer", "roll", "rolls", "paneer roll", "paneer rolls"],
      },
      {
        itemId: "ITEM-ER-03",
        restaurantId: "REST-EATRIGHT-01",
        restaurantName: "EatRight Campus Kitchen",
        name: "Hyderabadi Dum Biryani",
        priceInr: 190,
        category: "Biryani",
        isVeg: true,
        eatRightScore: 81,
        inStock: true,
        keywords: ["biryani", "biryanis", "dum biryani", "hyderabadi"],
      },
      {
        itemId: "ITEM-ER-01",
        restaurantId: "REST-EATRIGHT-01",
        restaurantName: "EatRight Campus Kitchen",
        name: "Paneer Tikka Millet Bowl",
        priceInr: 149,
        category: "Bowls",
        isVeg: true,
        eatRightScore: 93,
        inStock: true,
        keywords: ["millet", "bowl", "khichdi", "protein", "healthy"],
      },
    ],
  },
  {
    restaurantId: "REST-99STORE-01",
    name: "99-Store Campus Thali",
    cuisines: ["North Indian", "Biryani", "Combos"],
    rating: 4.3,
    etaMinutes: 18,
    availabilityStatus: "OPEN",
    isEatRightPartner: false,
    distanceKm: 1.5,
    menu: [
      {
        itemId: "ITEM-99-01",
        restaurantId: "REST-99STORE-01",
        restaurantName: "99-Store Campus Thali",
        name: "Dal Tadka + 3 Phulka Combo",
        priceInr: 99,
        category: "Combos",
        isVeg: true,
        eatRightScore: 84,
        inStock: true,
        keywords: ["dal", "tadka", "phulka", "thali", "combo", "99"],
      },
    ],
  },
  {
    restaurantId: "REST-CLOSED-01",
    name: "NightOwl Express (Closed)",
    cuisines: ["Rolls", "Fast Food", "Biryani"],
    rating: 4.0,
    etaMinutes: 35,
    availabilityStatus: "CLOSED",
    isEatRightPartner: false,
    distanceKm: 1.1,
    menu: [
      {
        itemId: "ITEM-CL-01",
        restaurantId: "REST-CLOSED-01",
        restaurantName: "NightOwl Express (Closed)",
        name: "Midnight Paneer Roll",
        priceInr: 150,
        category: "Rolls",
        isVeg: true,
        eatRightScore: 58,
        inStock: false,
        keywords: ["paneer", "roll", "biryani"],
      },
    ],
  },
];

export interface FoodCouponFixture {
  code: string;
  description: string;
  discountPercent: number;
  maxDiscountInr: number;
  flatDiscountInr: number;
  minCartInr: number;
  waveOnly: boolean;
}

export const MOCK_FOOD_COUPONS: FoodCouponFixture[] = [
  {
    code: "CAMPUS20",
    description: "20% off Campus Wave Food subtotal (max Rs 150)",
    discountPercent: 20,
    maxDiscountInr: 150,
    flatDiscountInr: 0,
    minCartInr: 250,
    waveOnly: true,
  },
  {
    code: "FLAT50",
    description: "Flat Rs 50 off on orders above Rs 399",
    discountPercent: 0,
    maxDiscountInr: 50,
    flatDiscountInr: 50,
    minCartInr: 399,
    waveOnly: false,
  },
];

export interface InstamartProductFixture {
  spinId: string;
  skuId: string;
  name: string;
  brand: string;
  packSize: string;
  mrpInr: number;
  priceInr: number;
  serviceable: boolean;
  inStock: boolean;
  isGoTo: boolean;
  keywords: string[];
}

export const MOCK_INSTAMART_PRODUCTS: InstamartProductFixture[] = [
  {
    spinId: "SPIN_IM_COLDCOFFEE_250",
    skuId: "IM-COLDCOFFEE-250",
    name: "Cold Coffee Can",
    brand: "Storia Campus Roast",
    packSize: "250 ml",
    mrpInr: 65,
    priceInr: 59,
    serviceable: true,
    inStock: true,
    isGoTo: true,
    keywords: ["cold coffee", "cold coffees", "coffee", "iced coffee", "caffeine"],
  },
  {
    spinId: "SPIN_IM_MAGGI_4PK",
    skuId: "IM-MAGGI-4PK",
    name: "Masala Instant Noodles (4-Pack)",
    brand: "Maggi",
    packSize: "280 g",
    mrpInr: 60,
    priceInr: 56,
    serviceable: true,
    inStock: true,
    isGoTo: true,
    keywords: ["maggi", "noodles", "instant noodles", "ramen"],
  },
  {
    spinId: "SPIN_IM_ORS_500",
    skuId: "IM-ORS-500",
    name: "Electrolyte Hydration Drink",
    brand: "Fast&Up",
    packSize: "500 ml",
    mrpInr: 55,
    priceInr: 49,
    serviceable: true,
    inStock: true,
    isGoTo: true,
    keywords: ["electrolyte", "ors", "hydration", "energy drink"],
  },
  {
    spinId: "SPIN_IM_CHIPS_90G",
    skuId: "IM-CHIPS-90",
    name: "Classic Salted Kettle Chips",
    brand: "Lay's Gourmet",
    packSize: "90 g",
    mrpInr: 50,
    priceInr: 45,
    serviceable: true,
    inStock: true,
    isGoTo: false,
    keywords: ["chips", "snacks", "kettle chips"],
  },
  {
    spinId: "SPIN_IM_GELATO_UNSVC",
    skuId: "IM-GELATO-500",
    name: "Artisan Pistachio Gelato Tub",
    brand: "Bellissimo",
    packSize: "500 ml",
    mrpInr: 320,
    priceInr: 299,
    serviceable: false,
    inStock: false,
    isGoTo: false,
    keywords: ["gelato", "ice cream", "unserviceable"],
  },
];

export interface DineoutSlotFixture {
  slotId: string;
  day: string;
  timeLabel: string;
  reservationTime: string;
  dealItemId: string;
  dealLabel: string;
  discountPercent: number;
  seatsLeft: number;
}

export interface DineoutRestaurantFixture {
  restaurantId: string;
  name: string;
  area: string;
  cuisines: string[];
  rating: number;
  costForOneInr: number;
  latitude: number;
  longitude: number;
  dineCashEligible: boolean;
  slots: DineoutSlotFixture[];
}

export const MOCK_DINEOUT_RESTAURANTS: DineoutRestaurantFixture[] = [
  {
    restaurantId: "DO-SPICE-COURTYARD",
    name: "Spice Courtyard Bistro",
    area: "Indiranagar Campus Strip",
    cuisines: ["North Indian", "Continental", "Bowls"],
    rating: 4.5,
    costForOneInr: 229,
    latitude: 12.9784,
    longitude: 77.6408,
    dineCashEligible: true,
    slots: [
      {
        slotId: "SLOT-SC-SAT-2030",
        day: "SATURDAY",
        timeLabel: "8:30 PM",
        reservationTime: "2026-12-26T20:30:00+05:30",
        dealItemId: "DEAL-SC-CAMPUS20",
        dealLabel: "Campus Night Prebook: Rs 229/head Set Dinner",
        discountPercent: 20,
        seatsLeft: 8,
      },
      {
        slotId: "SLOT-SC-SAT-2130",
        day: "SATURDAY",
        timeLabel: "9:30 PM",
        reservationTime: "2026-12-26T21:30:00+05:30",
        dealItemId: "DEAL-SC-CAMPUS20",
        dealLabel: "Campus Night Prebook: Rs 229/head Set Dinner",
        discountPercent: 20,
        seatsLeft: 6,
      },
    ],
  },
  {
    restaurantId: "DO-TERRACOTTA",
    name: "Terracotta Student Grill",
    area: "Koramangala 4th Block",
    cuisines: ["Cafe", "Pizzas", "Mocktails"],
    rating: 4.3,
    costForOneInr: 265,
    latitude: 12.9352,
    longitude: 77.6245,
    dineCashEligible: true,
    slots: [
      {
        slotId: "SLOT-TC-SAT-2030",
        day: "SATURDAY",
        timeLabel: "8:30 PM",
        reservationTime: "2026-12-26T20:30:00+05:30",
        dealItemId: "DEAL-TC-SQ15",
        dealLabel: "15% off Weekend Squad Table",
        discountPercent: 15,
        seatsLeft: 10,
      },
    ],
  },
];

export interface SceneLocationFixture {
  locationId: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
}

export const MOCK_SCENE_LOCATIONS: SceneLocationFixture[] = [
  {
    locationId: "LOC-CAMPUS-BLR",
    city: "Bengaluru",
    area: "Indiranagar / Campus North",
    latitude: 12.9716,
    longitude: 77.5946,
  },
];

export interface SceneShowFixture {
  showId: string;
  venueId: string;
  venueName: string;
  day: string;
  displayTime: string;
  /** Raw upstream Unix seconds timestamp — pass verbatim to create_event_cart. */
  show_time_unix: number;
  ticketId: string;
  ticketTier: string;
  pricePerTicketInr: number;
  checkoutMode: "FREE" | "UPI" | "UNAVAILABLE";
  availableTickets: number;
}

export interface SceneEventFixture {
  eventId: string;
  title: string;
  category: string;
  description: string;
  day: string;
  venueId: string;
  venueName: string;
  area: string;
  latitude: number;
  longitude: number;
  durationMinutes: number;
  startingPriceInr: number;
  shows: SceneShowFixture[];
}

export const MOCK_SCENE_EVENTS: SceneEventFixture[] = [
  {
    eventId: "EVT-COMEDY-SAT-01",
    title: "Campus Laugh Club: Saturday Late-Night Standup",
    category: "COMEDY",
    description: "60-minute standup showcase featuring 4 Bengaluru campus comics.",
    day: "SATURDAY",
    venueId: "VEN-LOFT-IND",
    venueName: "The Loft Comedy Basement",
    area: "Indiranagar",
    latitude: 12.9781,
    longitude: 77.6401,
    durationMinutes: 90,
    startingPriceInr: 299,
    shows: [
      {
        showId: "SHOW-CLC-SAT-1830",
        venueId: "VEN-LOFT-IND",
        venueName: "The Loft Comedy Basement",
        day: "SATURDAY",
        displayTime: "Sat, 26 Dec · 6:30 PM IST",
        show_time_unix: 1798290000,
        ticketId: "TKT-CLC-GA",
        ticketTier: "Student Squad GA",
        pricePerTicketInr: 299,
        checkoutMode: "UPI",
        availableTickets: 18,
      },
      {
        showId: "SHOW-CLC-SAT-2000",
        venueId: "VEN-LOFT-IND",
        venueName: "The Loft Comedy Basement",
        day: "SATURDAY",
        displayTime: "Sat, 26 Dec · 8:00 PM IST",
        show_time_unix: 1798295400,
        ticketId: "TKT-CLC-GA-LATE",
        ticketTier: "Student Squad GA (Late)",
        pricePerTicketInr: 349,
        checkoutMode: "UPI",
        availableTickets: 12,
      },
    ],
  },
  {
    eventId: "EVT-MUSIC-SUN-01",
    title: "Campus Acoustic Open Mic",
    category: "MUSIC",
    description: "Free community acoustic night by hostel bands.",
    day: "SUNDAY",
    venueId: "VEN-COURTYARD",
    venueName: "Courtyard Amphitheatre",
    area: "Campus South",
    latitude: 12.9702,
    longitude: 77.5938,
    durationMinutes: 120,
    startingPriceInr: 0,
    shows: [
      {
        showId: "SHOW-AOM-SUN-1800",
        venueId: "VEN-COURTYARD",
        venueName: "Courtyard Amphitheatre",
        day: "SUNDAY",
        displayTime: "Sun, 27 Dec · 6:00 PM IST",
        show_time_unix: 1798374600,
        ticketId: "TKT-AOM-FREE",
        ticketTier: "Free RSVP",
        pricePerTicketInr: 0,
        checkoutMode: "FREE",
        availableTickets: 40,
      },
    ],
  },
];
