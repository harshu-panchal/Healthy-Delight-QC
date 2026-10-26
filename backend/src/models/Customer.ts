import mongoose, { Document, Schema } from 'mongoose';

export interface ICustomer extends Document {
  name: string;
  email: string;
  phone: string;
  dateOfBirth?: Date;
  profileImage?: string;
  registrationDate: Date;
  status: 'Active' | 'Inactive';
  customerType: 'retailer' | 'wholesaler';
  refCode: string;
  deliveryOtp: string; // Permanent 4-digit OTP for delivery verification
  totalOrders: number;
  totalSpent: number;
  walletAmount: number;
  // Location fields
  latitude?: number;
  longitude?: number;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  locationUpdatedAt?: Date;
  gstin?: string; // Optional GSTIN for GST-compliant invoices
  createdAt: Date;
  updatedAt: Date;
  notificationPreferences?: {
    email: boolean;
    sms: boolean;
    push: boolean;
  };
  fcmTokens?: string[];
  fcmTokenMobile?: string[];
  donationStats?: {
    totalDonated: number;
    lastDonationDate?: Date;
    impactDescription?: string;
  };
  accountPrivacy?: {
    hideSensitiveItems: boolean;
  };
}


const CustomerSchema = new Schema<ICustomer>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: false,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: function (v: string) {
          // Allow empty or valid email format
          if (!v) return true;
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        },
        message: 'Please enter a valid email address',
      },
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      unique: true,
      trim: true,
      validate: {
        validator: function (v: string) {
          return /^[0-9]{10}$/.test(v);
        },
        message: 'Phone number must be 10 digits',
      },
    },
    dateOfBirth: {
      type: Date,
    },
    profileImage: {
      type: String,
    },
    registrationDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
    },
    customerType: {
      type: String,
      enum: ['retailer', 'wholesaler'],
      default: 'retailer',
    },
    refCode: {
      type: String,
      unique: true,
      trim: true,
      uppercase: true,
    },
    deliveryOtp: {
      type: String,
      trim: true,
    },
    totalOrders: {
      type: Number,
      default: 0,
      min: [0, 'Total orders cannot be negative'],
    },
    totalSpent: {
      type: Number,
      default: 0,
      min: [0, 'Total spent cannot be negative'],
    },
    walletAmount: {
      type: Number,
      default: 0,
    },
    // Location fields
    latitude: {
      type: Number,
    },
    longitude: {
      type: Number,
    },
    address: {
      type: String,
      trim: true,
    },
    city: {
      type: String,
      trim: true,
    },
    state: {
      type: String,
      trim: true,
    },
    pincode: {
      type: String,
      trim: true,
    },
    locationUpdatedAt: {
      type: Date,
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      validate: {
        validator: function (v: string) {
          // Allow empty/null (GSTIN removal) or validate official format
          if (!v) return true;
          return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(v);
        },
        message: 'Invalid GSTIN format. Must be a 15-character alphanumeric string (e.g., 27AAAAA0000A1Z5)',
      },
    },
    notificationPreferences: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
    },
    fcmTokens: {
      type: [String],
      default: [],
    },
    fcmTokenMobile: {
      type: [String],
      default: [],
    },
    donationStats: {
      totalDonated: { type: Number, default: 0 },
      lastDonationDate: Date,
      impactDescription: String,
    },
    accountPrivacy: {
      hideSensitiveItems: { type: Boolean, default: false },
    },
  },

  {
    timestamps: true,
  }
);

// Generate refCode and deliveryOtp before saving if not provided
CustomerSchema.pre('save', async function (next) {
  if (!this.refCode) {
    // Generate a unique refCode (e.g., first 4 letters of name + random 4 chars)
    const namePart = this.name
      .replace(/\s+/g, '')
      .substring(0, 4)
      .toUpperCase();
    const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
    this.refCode = `${namePart}${randomPart}`;
  }
  if (!this.deliveryOtp) {
    // Generate permanent 4-digit delivery OTP
    this.deliveryOtp = Math.floor(1000 + Math.random() * 9000).toString();
  }
  next();
});

const Customer = mongoose.model<ICustomer>('Customer', CustomerSchema);

export default Customer;

