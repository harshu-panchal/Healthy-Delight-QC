export interface Category {
  id: string;
  _id?: string;
  name: string;
  slug?: string;
  icon?: string; // emoji or small label
  imageUrl?: string; // optional imported image path
}

export interface Product {
  id: string;
  _id?: string;
  name: string;
  productName?: string;
  description?: string;
  smallDescription?: string;
  pack: string;
  price: number;
  mrp?: number;
  discPrice?: number;
  variations?: Array<{
    title?: string; // made optional as per user data which has name/value
    name?: string;
    value?: string;
    price: number;
    discPrice?: number;
    stock?: number;
    status?: string;
    _id?: { $oid: string } | string;
    minWholesaleQty?: number;
    wholesalePrice?: number;
    wholesaleDiscPrice?: number;
  }>;
  imageUrl?: string;
  mainImage?: string;
  categoryId: string;
  category?: Category;
  tags?: string[];
  rating?: number;
  reviews?: number;
  deliveryTime?: number;
  stock?: number;
  publish?: boolean;
  status?: string;
  madeIn?: string;
  manufacturer?: string;
  fssaiLicNo?: string;
  isReturnable?: boolean;
  maxReturnDays?: number;
  sellerId?: string;
  isAvailable?: boolean;
  tax?: {
    name: string;
    percentage: number;
  };
  wholesale?: {
    enabled: boolean;
    minimumOrderQuantity: number;
    pricePerUnit: number;
    stock: number;
    allowBackOrder: boolean;
    status: "Active" | "Inactive";
    pricingTiers: Array<{ minimumQuantity: number; price: number }>;
  };
}

