import { useState, useEffect } from 'react';
import { getAllSellers, updateSellerStatus, deleteSeller, Seller as SellerType, updateSeller } from '../../../services/api/sellerService';
import { updateSellerSubscriptionCommission } from '../../../services/api/admin/adminSubscriptionService';
import SellerServiceMap from '../components/SellerServiceMap';

interface Seller {
    _id: string;
    id?: number; // For backward compatibility with existing code
    name: string;
    sellerName: string;
    storeName: string;
    phone: string;
    mobile: string;
    email: string;
    logo?: string;
    balance: number;
    commission: number;
    subscriptionCommissionRate?: number;
    categories: string[];
    status: 'Approved' | 'Pending' | 'Rejected';
    needApproval: boolean;
    // Additional fields from signup
    category?: string;
    address?: string;
    city?: string;
    serviceableArea?: string;
    panCard?: string;
    taxName?: string;
    taxNumber?: string;
    searchLocation?: string;
    latitude?: string;
    longitude?: string;
    serviceRadiusKm?: number;
    accountName?: string;
    bankName?: string;
    branch?: string;
    accountNumber?: string;
    ifsc?: string;
    profile?: string;
    idProof?: string;
    addressProof?: string;
    requireProductApproval?: boolean;
    viewCustomerDetails?: boolean;
}

// Helper function to convert backend seller to frontend format
const mapSellerToFrontend = (seller: SellerType & { subscriptionCommissionRate?: number }): Seller => {
    return {
        _id: seller._id,
        id: parseInt(seller._id.slice(-6), 16) || 0, // Generate a numeric ID from MongoDB _id
        name: seller.sellerName,
        sellerName: seller.sellerName,
        storeName: seller.storeName,
        phone: seller.mobile,
        mobile: seller.mobile,
        email: seller.email,
        logo: seller.logo || '/api/placeholder/40/40',
        balance: seller.balance || 0,
        commission: seller.commission || 0,
        subscriptionCommissionRate: seller.subscriptionCommissionRate || 0,
        categories: seller.categories || [],
        status: seller.status,
        needApproval: seller.status === 'Pending',
        category: seller.category,
        address: seller.address,
        city: seller.city,
        serviceableArea: seller.serviceableArea,
        panCard: seller.panCard,
        taxName: seller.taxName,
        taxNumber: seller.taxNumber,
        searchLocation: seller.searchLocation,
        latitude: seller.latitude,
        longitude: seller.longitude,
        serviceRadiusKm: seller.serviceRadiusKm,
        accountName: seller.accountName,
        bankName: seller.bankName,
        branch: seller.branch,
        accountNumber: seller.accountNumber,
        ifsc: seller.ifsc,
        profile: seller.profile,
        idProof: seller.idProof,
        addressProof: seller.addressProof,
        requireProductApproval: seller.requireProductApproval,
        viewCustomerDetails: seller.viewCustomerDetails,
    };
};

// Stable fallback logo to avoid endless reload loops when logo is missing
const FALLBACK_LOGO =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40" fill="none">
            <rect width="40" height="40" rx="8" fill="#E5F3F2"/>
            <path d="M20 19c2.761 0 5-2.239 5-5s-2.239-5-5-5-5 2.239-5 5 2.239 5 5 5Zm0 2.5c-3.333 0-10 1.667-10 5v1.5c0 .552.448 1 1 1h18c.552 0 1-.448 1-1V26.5c0-3.333-6.667-5-10-5Z" fill="#0F766E"/>
        </svg>`
    );

export default function AdminManageSellerList() {
    const [sellers, setSellers] = useState<Seller[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>('');
    const [successMessage, setSuccessMessage] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState('');
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [sortColumn, setSortColumn] = useState<string | null>(null);
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
    const [selectedSeller, setSelectedSeller] = useState<Seller | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSeller, setEditingSeller] = useState<Seller | null>(null);
    const [editForm, setEditForm] = useState<Partial<Seller>>({});
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isUpdatingRadius, setIsUpdatingRadius] = useState(false);
    const [newRadius, setNewRadius] = useState<number>(10);

    // Fetch sellers from backend
    useEffect(() => {
        const fetchSellers = async () => {
            try {
                setLoading(true);
                setError('');
                const response = await getAllSellers();
                if (response.success && response.data) {
                    const mappedSellers = response.data.map(mapSellerToFrontend);
                    setSellers(mappedSellers);
                } else {
                    setError('Failed to fetch sellers');
                }
            } catch (err: any) {
                console.error('Error fetching sellers:', err);
                // Show a clear message when the admin is not authenticated/authorized
                if (err?.response?.status === 401 || err?.response?.status === 403) {
                    setError('Please login as admin to view sellers.');
                } else {
                    setError(err.response?.data?.message || 'Failed to fetch sellers. Please try again.');
                }
                // Show empty on error - no mock data fallback
                setSellers([]);
            } finally {
                setLoading(false);
            }
        };

        fetchSellers();
    }, []);

    const handleSort = (column: string) => {
        if (sortColumn === column) {
            setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
        } else {
            setSortColumn(column);
            setSortDirection('asc');
        }
    };

    const SortIcon = ({ column }: { column: string }) => (
        <span className="text-neutral-400 text-xs ml-1">
            {sortColumn === column ? (sortDirection === 'asc' ? '↑' : '↓') : '⇅'}
        </span>
    );

    // Filter sellers
    let filteredSellers = sellers.filter(seller =>
        seller.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        seller.storeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        seller.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        seller.phone.includes(searchTerm) ||
        seller.mobile.includes(searchTerm)
    );

    // Sort sellers
    if (sortColumn) {
        filteredSellers = [...filteredSellers].sort((a, b) => {
            let aValue: any;
            let bValue: any;

            switch (sortColumn) {
                case 'id':
                    aValue = a._id;
                    bValue = b._id;
                    break;
                case 'name':
                    aValue = a.name;
                    bValue = b.name;
                    break;
                case 'storeName':
                    aValue = a.storeName;
                    bValue = b.storeName;
                    break;
                case 'balance':
                    aValue = a.balance;
                    bValue = b.balance;
                    break;
                case 'commission':
                    aValue = a.commission;
                    bValue = b.commission;
                    break;
                case 'status':
                    aValue = a.status;
                    bValue = b.status;
                    break;
                default:
                    return 0;
            }

            if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }

    const totalPages = Math.ceil(filteredSellers.length / rowsPerPage);
    const startIndex = (currentPage - 1) * rowsPerPage;
    const endIndex = startIndex + rowsPerPage;
    const displayedSellers = filteredSellers.slice(startIndex, endIndex);

    const handleExport = () => {
        const headers = ['Id', 'Name', 'Store Name', 'Contact', 'Balance', 'Commission', 'Status'];
        const csvContent = [
            headers.join(','),
            ...filteredSellers.map(seller => [
                seller.id,
                `"${seller.name}"`,
                `"${seller.storeName}"`,
                `"${seller.phone}, ${seller.email}"`,
                seller.balance,
                `${seller.commission}%`,
                seller.status
            ].join(','))
        ].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `sellers_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const isCoordinate = (str?: string) => {
        if (!str) return false;
        const trimmed = str.trim();
        return /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(trimmed);
    };

    const handleEdit = async (id: number | string) => {
        const sellerId = typeof id === 'number' ? sellers.find(s => s.id === id)?._id : id;
        const seller = sellers.find(s => s._id === sellerId);
        if (seller) {
            setEditingSeller(seller);
            setNewRadius(seller.serviceRadiusKm || 10);
            
            // Set initial copy of seller data to editForm
            const initialForm = { ...seller };
            setEditForm(initialForm);
            setIsEditModalOpen(true);

            // Asynchronously resolve coordinates to actual address if coordinates are stored
            const hasCoords = seller.latitude && seller.longitude;
            const isAddressCoord = isCoordinate(seller.address);
            const isLocationCoord = isCoordinate(seller.searchLocation);

            if (hasCoords && (isAddressCoord || !seller.address || isLocationCoord || !seller.searchLocation)) {
                try {
                    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || 'AIzaSyBRHvhhxVDQyYkOryyo2IA19GuDFqsYD30';
                    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${seller.latitude},${seller.longitude}&key=${apiKey}`;
                    const res = await fetch(url);
                    const data = await res.json();
                    if (data.status === 'OK' && data.results && data.results.length > 0) {
                        const actualAddress = data.results[0].formatted_address;
                        setEditForm(prev => ({
                            ...prev,
                            address: isAddressCoord || !seller.address ? actualAddress : (prev.address || ''),
                            searchLocation: isLocationCoord || !seller.searchLocation ? actualAddress : (prev.searchLocation || '')
                        }));
                    }
                } catch (error) {
                    console.error('Failed to reverse geocode coordinate fields:', error);
                }
            }
        }
    };

    const handleSaveChanges = async () => {
        if (!editingSeller || !editForm) return;

        if (editForm.accountNumber && (editForm.accountNumber.length < 9 || editForm.accountNumber.length > 18 || !/^\d+$/.test(editForm.accountNumber))) {
            setError('Account Number must be between 9 and 18 digits');
            setTimeout(() => setError(''), 3000);
            return;
        }

        if (editForm.panCard && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(editForm.panCard.toUpperCase())) {
            setError('Invalid PAN Card format. Must be 5 letters, 4 numbers, followed by 1 letter (e.g., ABCDE1234F)');
            setTimeout(() => setError(''), 3000);
            return;
        }

        try {
            setIsUpdatingRadius(true);
            const updatePayload: Partial<SellerType> = {
                sellerName: editForm.sellerName || '',
                storeName: editForm.storeName || '',
                email: editForm.email || '',
                mobile: editForm.mobile || '',
                commission: Number(editForm.commission) || 0,
                address: editForm.address || '',
                city: editForm.city || '',
                serviceableArea: editForm.serviceableArea || '',
                latitude: editForm.latitude || '',
                longitude: editForm.longitude || '',
                serviceRadiusKm: Number(newRadius) || 10,
                panCard: editForm.panCard || '',
                taxName: editForm.taxName || '',
                taxNumber: editForm.taxNumber || '',
                accountName: editForm.accountName || '',
                bankName: editForm.bankName || '',
                branch: editForm.branch || '',
                accountNumber: editForm.accountNumber || '',
                ifsc: editForm.ifsc || '',
                requireProductApproval: editForm.requireProductApproval || false,
                viewCustomerDetails: editForm.viewCustomerDetails || false,
            };

            const response = await updateSeller(editingSeller._id, updatePayload);
            if (response.success) {
                if (editForm.subscriptionCommissionRate !== undefined) {
                    try {
                        await updateSellerSubscriptionCommission(editingSeller._id, Number(editForm.subscriptionCommissionRate) || 0);
                    } catch (commErr) {
                        console.error('Error updating seller subscription commission:', commErr);
                    }
                }
                const updatedSellerFrontend = mapSellerToFrontend({
                    ...response.data,
                    subscriptionCommissionRate: editForm.subscriptionCommissionRate !== undefined ? Number(editForm.subscriptionCommissionRate) : response.data.subscriptionCommissionRate
                });
                setSellers(sellers.map(s => s._id === editingSeller._id ? updatedSellerFrontend : s));
                setSuccessMessage('Seller details updated successfully');
                setIsEditModalOpen(false);
                setEditingSeller(null);
                setTimeout(() => setSuccessMessage(''), 3000);
            } else {
                setError('Failed to update seller details');
                setTimeout(() => setError(''), 3000);
            }
        } catch (error: any) {
            console.error('Error updating seller details:', error);
            setError(error.response?.data?.message || 'Failed to update seller details');
            setTimeout(() => setError(''), 3000);
        } finally {
            setIsUpdatingRadius(false);
        }
    };

    const handleUpdateRadius = async () => {
        if (!editingSeller) return;

        try {
            setIsUpdatingRadius(true);
            const response = await updateSeller(editingSeller._id, { serviceRadiusKm: newRadius });
            if (response.success) {
                setEditingSeller({ ...editingSeller, serviceRadiusKm: newRadius });
                // Also update the seller in the main list
                setSellers(sellers.map(s => s._id === editingSeller._id ? { ...s, serviceRadiusKm: newRadius } : s));
                setSuccessMessage('Service radius updated successfully');
                setTimeout(() => setSuccessMessage(''), 3000);
            }
        } catch (error) {
            console.error('Error updating radius:', error);
            setError('Failed to update service radius');
            setTimeout(() => setError(''), 3000);
        } finally {
            setIsUpdatingRadius(false);
        }
    };

    const handleApprove = async (id: number | string) => {
        const sellerId = typeof id === 'number' ? sellers.find(s => s.id === id)?._id : id;
        if (!sellerId) return;

        try {
            const response = await updateSellerStatus(sellerId, 'Approved');
            if (response.success) {
                // Update local state
                setSellers(prevSellers =>
                    prevSellers.map(seller =>
                        seller._id === sellerId
                            ? { ...seller, status: 'Approved', needApproval: false }
                            : seller
                    )
                );
                setSuccessMessage('Seller has been approved.');
                setIsEditModalOpen(false);
                setEditingSeller(null);
                setTimeout(() => setSuccessMessage(''), 3000);
            } else {
                setError('Failed to approve seller. Please try again.');
            }
        } catch (err: any) {
            console.error('Error approving seller:', err);
            setError(err.response?.data?.message || 'Failed to approve seller. Please try again.');
        }
    };

    const handleReject = async (id: number | string) => {
        const sellerId = typeof id === 'number' ? sellers.find(s => s.id === id)?._id : id;
        if (!sellerId) return;

        try {
            const response = await updateSellerStatus(sellerId, 'Rejected');
            if (response.success) {
                // Update local state
                setSellers(prevSellers =>
                    prevSellers.map(seller =>
                        seller._id === sellerId
                            ? { ...seller, status: 'Rejected', needApproval: false }
                            : seller
                    )
                );
                setSuccessMessage('Seller has been rejected.');
                setIsEditModalOpen(false);
                setEditingSeller(null);
                setTimeout(() => setSuccessMessage(''), 3000);
            } else {
                setError('Failed to reject seller. Please try again.');
            }
        } catch (err: any) {
            console.error('Error rejecting seller:', err);
            setError(err.response?.data?.message || 'Failed to reject seller. Please try again.');
        }
    };

    const handleCloseEditModal = () => {
        setIsEditModalOpen(false);
        setEditingSeller(null);
    };

    const handleDelete = async (id: number | string) => {
        const sellerId = typeof id === 'number' ? sellers.find(s => s.id === id)?._id : id;
        if (!sellerId) return;

        if (window.confirm('Are you sure you want to delete this seller?')) {
            try {
                const response = await deleteSeller(sellerId);
                if (response.success) {
                    // Remove from local state
                    setSellers(prevSellers => prevSellers.filter(seller => seller._id !== sellerId));
                    setSuccessMessage('Seller deleted successfully.');
                    setTimeout(() => setSuccessMessage(''), 3000);
                } else {
                    setError('Failed to delete seller. Please try again.');
                }
            } catch (err: any) {
                console.error('Error deleting seller:', err);
                setError(err.response?.data?.message || 'Failed to delete seller. Please try again.');
            }
        }
    };

    const handleViewCategories = (seller: Seller) => {
        setSelectedSeller(seller);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setSelectedSeller(null);
    };

    return (
        <div className="flex flex-col h-full bg-gray-50">
            {/* Page Content */}
            <div className="flex-1 p-6">
                {/* Main Panel */}
                <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
                    <div className="bg-neutral-50 border-b border-neutral-200 px-6 py-4 rounded-t-lg">
                        <h2 className="text-lg font-semibold text-neutral-800">View Seller List</h2>
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div className="p-4 bg-red-50 border-l-4 border-red-500 text-red-700 flex items-center justify-between">
                            <p className="text-sm">{error}</p>
                            <button
                                onClick={() => setError('')}
                                className="text-red-700 hover:text-red-900 ml-4 text-lg font-bold"
                                type="button"
                            >
                                ×
                            </button>
                        </div>
                    )}
                    {/* Success Message */}
                    {successMessage && (
                        <div className="p-4 bg-cream border-l-4 border-primary text-neutral-800 flex items-center justify-between">
                            <p className="text-sm">{successMessage}</p>
                            <button
                                onClick={() => setSuccessMessage('')}
                                className="text-neutral-700 hover:text-neutral-900 ml-4 text-lg font-bold"
                                type="button"
                            >
                                ×
                            </button>
                        </div>
                    )}

                    {/* Loading State */}
                    {loading && (
                        <div className="p-8 text-center">
                            <p className="text-neutral-600">Loading sellers...</p>
                        </div>
                    )}

                    {/* Controls */}
                    <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-neutral-600">Show</span>
                            <select
                                value={rowsPerPage}
                                onChange={(e) => {
                                    setRowsPerPage(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="bg-white border border-neutral-300 rounded py-1.5 px-3 text-sm focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                            >
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleExport}
                                className="bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white px-3 py-1.5 rounded text-sm font-medium flex items-center gap-1 transition-all active:scale-95"
                            >
                                Export
                                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="6 9 12 15 18 9"></polyline>
                                </svg>
                            </button>
                            <div className="relative">
                                <input
                                    type="text"
                                    className="px-3 py-1.5 bg-neutral-100 border-none rounded text-sm focus:ring-1 focus:ring-primary w-48"
                                    value={searchTerm}
                                    onChange={(e) => {
                                        setSearchTerm(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    placeholder="Search..."
                                />
                            </div>
                        </div>
                    </div>

                    {/* Table */}
                    {!loading && (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-neutral-50 text-xs font-bold text-neutral-800 border-b border-neutral-200">
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('id')}
                                        >
                                            <div className="flex items-center">
                                                Id <SortIcon column="id" />
                                            </div>
                                        </th>
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('name')}
                                        >
                                            <div className="flex items-center">
                                                Name <SortIcon column="name" />
                                            </div>
                                        </th>
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('storeName')}
                                        >
                                            <div className="flex items-center">
                                                Store Name <SortIcon column="storeName" />
                                            </div>
                                        </th>
                                        <th className="p-4">
                                            Contact
                                        </th>
                                        <th className="p-4">
                                            Logo
                                        </th>
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('balance')}
                                        >
                                            <div className="flex items-center">
                                                Balance <SortIcon column="balance" />
                                            </div>
                                        </th>
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('commission')}
                                        >
                                            <div className="flex items-center">
                                                Commission <SortIcon column="commission" />
                                            </div>
                                        </th>
                                        <th className="p-4">
                                            Category
                                        </th>
                                        <th
                                            className="p-4 cursor-pointer hover:bg-neutral-100 transition-colors"
                                            onClick={() => handleSort('status')}
                                        >
                                            <div className="flex items-center">
                                                Status <SortIcon column="status" />
                                            </div>
                                        </th>
                                        <th className="p-4">
                                            Need Approval?
                                        </th>
                                        <th className="p-4">
                                            Action
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {displayedSellers.map((seller) => (
                                        <tr key={seller._id} className="hover:bg-neutral-50 transition-colors text-sm text-neutral-700 border-b border-neutral-200">
                                            <td className="p-4 align-middle">{seller.id || seller._id.slice(-6)}</td>
                                            <td className="p-4 align-middle">{seller.name}</td>
                                            <td className="p-4 align-middle">{seller.storeName}</td>
                                            <td className="p-4 align-middle">
                                                <div className="text-xs">
                                                    <div>{seller.phone}</div>
                                                    <div className="text-neutral-500">{seller.email}</div>
                                                </div>
                                            </td>
                                            <td className="p-4 align-middle">
                                                <img
                                                    src={(seller.logo && seller.logo.trim() !== '') ? seller.logo : FALLBACK_LOGO}
                                                    alt={seller.storeName}
                                                    className="w-10 h-10 object-cover rounded"
                                                    loading="lazy"
                                                    onError={(e) => {
                                                        const img = e.currentTarget;
                                                        if (img.dataset.fallbackApplied === 'true') return;
                                                        img.dataset.fallbackApplied = 'true';
                                                        img.src = FALLBACK_LOGO;
                                                    }}
                                                />
                                            </td>
                                            <td className="p-4 align-middle">{seller.balance.toFixed(2)}</td>
                                            <td className="p-4 align-middle">{(seller.commission === 0 || !seller.commission ? 10 : seller.commission).toFixed(2)}%</td>
                                            <td className="p-4 align-middle">
                                                <button
                                                    onClick={() => handleViewCategories(seller)}
                                                    className="px-3 py-1.5 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white text-xs font-medium rounded transition-all active:scale-95 flex items-center gap-1"
                                                >
                                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                                                        <circle cx="12" cy="12" r="3"></circle>
                                                    </svg>
                                                    View ({seller.categories.length})
                                                </button>
                                            </td>
                                            <td className="p-4 align-middle">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${seller.status === 'Approved'
                                                        ? 'bg-cream text-neutral-800'
                                                        : seller.status === 'Pending'
                                                            ? 'bg-yellow-100 text-yellow-800'
                                                            : 'bg-red-100 text-red-800'
                                                    }`}>
                                                    {seller.status}
                                                </span>
                                            </td>
                                            <td className="p-4 align-middle">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${seller.needApproval
                                                        ? 'bg-pink-100 text-pink-800'
                                                        : 'bg-pink-100 text-pink-800'
                                                    }`}>
                                                    {seller.needApproval ? 'Yes' : 'No'}
                                                </span>
                                            </td>
                                            <td className="p-4 align-middle">
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={() => handleEdit(seller._id)}
                                                        className="p-1.5 text-primary hover:bg-cream rounded transition-colors"
                                                        title="Edit"
                                                    >
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                                                        </svg>
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(seller._id)}
                                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                                                        title="Delete"
                                                    >
                                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                            <polyline points="3 6 5 6 21 6"></polyline>
                                                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                                                        </svg>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {displayedSellers.length === 0 && (
                                        <tr>
                                            <td colSpan={11} className="p-8 text-center text-neutral-400">
                                                No sellers found.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* Pagination Footer */}
                    {!loading && (
                        <div className="px-4 sm:px-6 py-3 border-t border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-0">
                            <div className="text-xs sm:text-sm text-neutral-700">
                                Showing {startIndex + 1} to {Math.min(endIndex, filteredSellers.length)} of {filteredSellers.length} entries
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                                    disabled={currentPage === 1}
                                    className={`p-2 border border-neutral-800 rounded ${currentPage === 1
                                            ? 'text-neutral-400 cursor-not-allowed bg-neutral-50'
                                            : 'text-primary hover:bg-cream'
                                        }`}
                                    aria-label="Previous page"
                                >
                                    <svg
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <path
                                            d="M15 18L9 12L15 6"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                </button>
                                <button
                                    className="px-3 py-1.5 border border-neutral-800 bg-primary border-primary text-white rounded font-medium text-sm transition-all active:scale-95"
                                >
                                    {currentPage}
                                </button>
                                <button
                                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                                    disabled={currentPage === totalPages}
                                    className={`p-2 border border-neutral-800 rounded ${currentPage === totalPages
                                            ? 'text-neutral-400 cursor-not-allowed bg-neutral-50'
                                            : 'text-primary hover:bg-cream'
                                        }`}
                                    aria-label="Next page"
                                >
                                    <svg
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <path
                                            d="M9 18L15 12L9 6"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Footer */}
            <footer className="text-center py-4 text-sm text-neutral-600 border-t border-neutral-200 bg-white">
                Copyright © {new Date().getFullYear()}. Developed By{' '}
                <a href="#" className="text-primary-dark hover:underline">Healthy Delight</a>
            </footer>

            {/* Categories Modal */}
            {isModalOpen && selectedSeller && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" onClick={handleCloseModal}>
                    <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                        {/* Modal Header */}
                        <div className="bg-neutral-50 border-b border-neutral-200 px-6 py-4 rounded-t-lg flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-semibold text-neutral-800">Categories</h3>
                                <p className="text-sm text-neutral-500 mt-1">{selectedSeller.storeName} - {selectedSeller.name}</p>
                            </div>
                            <button
                                onClick={handleCloseModal}
                                className="text-neutral-400 hover:text-neutral-600 transition-colors p-1"
                                aria-label="Close modal"
                            >
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                </svg>
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto flex-1">
                            {selectedSeller.categories.length > 0 ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {selectedSeller.categories.map((category, index) => (
                                        <div
                                            key={index}
                                            className="flex items-center gap-2 px-4 py-3 bg-cream border border-primary-200 rounded-lg hover:bg-cream transition-colors"
                                        >
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary flex-shrink-0">
                                                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                                                <polyline points="22 4 12 14.01 9 11.01"></polyline>
                                            </svg>
                                            <span className="text-sm font-medium text-neutral-900">{category}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-8 text-neutral-400">
                                    <p>No categories assigned to this seller.</p>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-neutral-200 flex justify-end">
                                <button
                                    onClick={handleCloseModal}
                                    className="px-4 py-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white rounded text-sm font-medium transition-all active:scale-95"
                                >
                                    Close
                                </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Seller Modal */}
            {isEditModalOpen && editingSeller && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" onClick={handleCloseEditModal}>
                    <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                        {/* Modal Header */}
                        <div className="bg-neutral-50 border-b border-neutral-200 px-6 py-4 rounded-t-lg flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-semibold text-neutral-800">Edit Seller - {editingSeller.name}</h3>
                                <p className="text-sm text-neutral-500 mt-1">View and manage seller details</p>
                            </div>
                            <button
                                onClick={handleCloseEditModal}
                                className="text-neutral-400 hover:text-neutral-600 transition-colors p-1"
                                aria-label="Close modal"
                            >
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                </svg>
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 overflow-y-auto flex-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                            <style>{`
                                .edit-seller-modal::-webkit-scrollbar {
                                    display: none;
                                }
                            `}</style>

                            <div className="space-y-6">
                                {/* Status Badge */}
                                <div className="flex items-center justify-between">
                                    <div>
                                        <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${editingSeller.status === 'Approved'
                                                ? 'bg-cream text-neutral-800'
                                                : editingSeller.status === 'Pending'
                                                    ? 'bg-yellow-100 text-yellow-800'
                                                    : 'bg-red-100 text-red-800'
                                            }`}>
                                            Status: {editingSeller.status}
                                        </span>
                                    </div>
                                    {editingSeller.status === 'Pending' && (
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => handleApprove(editingSeller._id)}
                                                className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded text-sm font-medium transition-colors flex items-center gap-2"
                                            >
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                                Approve
                                            </button>
                                            <button
                                                onClick={() => handleReject(editingSeller._id)}
                                                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded text-sm font-medium transition-colors flex items-center gap-2"
                                            >
                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                    <line x1="18" y1="6" x2="6" y2="18"></line>
                                                    <line x1="6" y1="6" x2="18" y2="18"></line>
                                                </svg>
                                                Reject
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Basic Information */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Basic Information</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Seller Name</label>
                                            <input
                                                type="text"
                                                value={editForm.sellerName || ''}
                                                onChange={(e) => setEditForm({ ...editForm, sellerName: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Store Name</label>
                                            <input
                                                type="text"
                                                value={editForm.storeName || ''}
                                                onChange={(e) => setEditForm({ ...editForm, storeName: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Email</label>
                                            <input
                                                type="email"
                                                value={editForm.email || ''}
                                                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Phone</label>
                                            <input
                                                type="text"
                                                value={editForm.phone || ''}
                                                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value, mobile: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Category</label>
                                            <input
                                                type="text"
                                                value={editForm.category || ''}
                                                onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Commission (%)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max="100"
                                                value={editForm.commission !== undefined ? (editForm.commission === 0 ? 10 : editForm.commission) : 10}
                                                onChange={(e) => setEditForm({ ...editForm, commission: parseFloat(e.target.value) || 0 })}
                                                className="w-full px-3 py-2 border-2 border-primary rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none font-bold text-primary"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Subscription Commission Rate (%)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max="100"
                                                value={editForm.subscriptionCommissionRate !== undefined ? editForm.subscriptionCommissionRate : 0}
                                                onChange={(e) => setEditForm({ ...editForm, subscriptionCommissionRate: parseFloat(e.target.value) || 0 })}
                                                className="w-full px-3 py-2 border-2 border-emerald-600 rounded text-sm focus:ring-1 focus:ring-emerald-600 focus:border-emerald-600 focus:outline-none font-bold text-emerald-700"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Address Information */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Address Information</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="md:col-span-2">
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Address</label>
                                            <input
                                                type="text"
                                                value={editForm.address || ''}
                                                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">City</label>
                                            <input
                                                type="text"
                                                value={editForm.city || ''}
                                                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Serviceable Area</label>
                                            <input
                                                type="text"
                                                value={editForm.serviceableArea || ''}
                                                onChange={(e) => setEditForm({ ...editForm, serviceableArea: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Location / Address Reference</label>
                                            <input
                                                type="text"
                                                value={editForm.searchLocation || ''}
                                                onChange={(e) => setEditForm({ ...editForm, searchLocation: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Latitude</label>
                                            <input
                                                type="text"
                                                value={editForm.latitude || ''}
                                                onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Longitude</label>
                                            <input
                                                type="text"
                                                value={editForm.longitude || ''}
                                                onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Service Area Map */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Service Area Visualization</h4>
                                    {editingSeller.latitude && editingSeller.longitude ? (
                                        <div className="space-y-4">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                                                <div>
                                                    <label className="text-xs text-neutral-500 mb-1 block">Service Radius (km)</label>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="number"
                                                            min="0.1"
                                                            max="100"
                                                            step="0.1"
                                                            value={newRadius}
                                                            onChange={(e) => setNewRadius(parseFloat(e.target.value))}
                                                            className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-primary focus:border-primary"
                                                        />
                                                        <button
                                                            onClick={handleUpdateRadius}
                                                            disabled={isUpdatingRadius || newRadius === editingSeller.serviceRadiusKm}
                                                            className="px-4 py-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white rounded text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95 whitespace-nowrap"
                                                        >
                                                            {isUpdatingRadius ? 'Updating...' : 'Update Radius'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="h-[300px] w-full">
                                                <SellerServiceMap
                                                    latitude={parseFloat(editingSeller.latitude)}
                                                    longitude={parseFloat(editingSeller.longitude)}
                                                    radiusKm={newRadius}
                                                    storeName={editingSeller.storeName}
                                                />
                                            </div>
                                            <p className="text-xs text-neutral-500 italic">
                                                * Adjust the radius above to see the service area change dynamically.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="p-8 text-center border-2 border-dashed border-neutral-200 rounded-lg">
                                            <p className="text-sm text-neutral-500">No coordinates available for this seller.</p>
                                            <p className="text-xs text-neutral-400 mt-1">Please update the seller's latitude and longitude to see the service map.</p>
                                        </div>
                                    )}
                                </div>

                                {/* Tax Information */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Tax Information</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">PAN Card</label>
                                            <input
                                                type="text"
                                                pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]{1}"
                                                maxLength={10}
                                                title="PAN Card number must be in the format: 5 letters, 4 numbers, and 1 letter (e.g., ABCDE1234F)"
                                                value={editForm.panCard || ''}
                                                onChange={(e) => setEditForm({ ...editForm, panCard: e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 10) })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Tax Name</label>
                                            <input
                                                type="text"
                                                value={editForm.taxName || ''}
                                                onChange={(e) => setEditForm({ ...editForm, taxName: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Tax Number</label>
                                            <input
                                                type="text"
                                                value={editForm.taxNumber || ''}
                                                onChange={(e) => setEditForm({ ...editForm, taxNumber: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Bank Information */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Bank Information</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Account Name</label>
                                            <input
                                                type="text"
                                                value={editForm.accountName || ''}
                                                onChange={(e) => setEditForm({ ...editForm, accountName: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Bank Name</label>
                                            <input
                                                type="text"
                                                value={editForm.bankName || ''}
                                                onChange={(e) => setEditForm({ ...editForm, bankName: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Branch</label>
                                            <input
                                                type="text"
                                                value={editForm.branch || ''}
                                                onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Account Number</label>
                                            <input
                                                type="text"
                                                pattern="[0-9]{9,18}"
                                                maxLength={18}
                                                title="Account number must be between 9 and 18 digits"
                                                value={editForm.accountNumber || ''}
                                                onChange={(e) => setEditForm({ ...editForm, accountNumber: e.target.value.replace(/\D/g, "").slice(0, 18) })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">IFSC Code</label>
                                            <input
                                                type="text"
                                                value={editForm.ifsc || ''}
                                                onChange={(e) => setEditForm({ ...editForm, ifsc: e.target.value })}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Settings */}
                                <div className="bg-neutral-50 rounded-lg p-4">
                                    <h4 className="text-sm font-semibold text-neutral-700 mb-3">Settings</h4>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Balance</label>
                                            <div className="w-full px-3 py-2 bg-neutral-100 border border-neutral-200 rounded text-sm font-medium text-neutral-800">
                                                ₹{editingSeller.balance.toFixed(2)}
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-xs font-semibold text-neutral-500 block mb-1">Categories Count</label>
                                            <div className="w-full px-3 py-2 bg-neutral-100 border border-neutral-200 rounded text-sm font-medium text-neutral-800">
                                                {editingSeller.categories.length} categories
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Categories */}
                                {editingSeller.categories.length > 0 && (
                                    <div className="bg-neutral-50 rounded-lg p-4">
                                        <h4 className="text-sm font-semibold text-neutral-700 mb-3">Categories</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {editingSeller.categories.map((category, index) => (
                                                <span
                                                    key={index}
                                                    className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-cream text-neutral-800"
                                                >
                                                    {category}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-6 py-4 border-t border-neutral-200 flex justify-end gap-2">
                            <button
                                onClick={handleSaveChanges}
                                disabled={isUpdatingRadius}
                                className="px-4 py-2 bg-primary hover:bg-opacity-90 text-white rounded text-sm font-medium transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isUpdatingRadius ? 'Saving...' : 'Save Changes'}
                            </button>
                            <button
                                onClick={handleCloseEditModal}
                                className="px-4 py-2 bg-white border-2 border-primary text-primary hover:bg-primary hover:text-white rounded text-sm font-medium transition-all active:scale-95"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

