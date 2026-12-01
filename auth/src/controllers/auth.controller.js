const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken")
const userModel = require("../models/user.model");
const redis = require("../db/redis")

async function registerUser(req, res) {
  try {
    const { username, email, fullName: { firstName, lastName }, password ,role} = req.body;

    const isUserExists = await userModel.findOne({
      //if username or email found in db then they return data
      $or: [{ username }, { email }]
    })
    if (isUserExists) {
      return res.status(409).json({ message: "username/email already exists" })
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await userModel.create({
      username,
      email,
      fullName: { firstName, lastName },
      password: hash,
      role:role||"user"
    });
    const token = jwt.sign({
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    }, process.env.JWT_SECRET, { expiresIn: "1d" })

    res.cookie("token", token, {
      http: true,
      secure: true,
      maxAge: 24 * 60 * 60 * 1000 // 1 day
    })

    const userResponse = user.toObject();
    delete userResponse.password;

    return res.status(201).json({
      message: "User registered successfully",
      user: userResponse,
    });
  }
  catch (error) {
    console.error("Error in Login User", error);
    return res.status(500).json({
      message: "Internal server error"
    })
  }

}

async function loginUser(req, res) {
  try {
    const { username, email, password } = req.body;
    const user = await userModel.findOne({ $or: [{ email }, { username }] }).select('+password')
    if (!user) {
      return res.status(401).json({
        message: "Invalid credentials"
      })
    }

    const isMatch = await bcrypt.compare(password, user.password || "")
    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid credentials"
      })
    }

    const token = jwt.sign({
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    }, process.env.JWT_SECRET, { expiresIn: "1d" })

    res.cookie(
      "token", token, {
      http: true,
      secure: true,
      maxAge: 24 * 60 * 60 * 1000 // 1 day
    })

    return res.status(200).json({
      message: "User logged in successfully",
      user: {
        id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        address: user.addresses
      }
    })

  } catch (err) {
    console.error("Error in Login User", err);
    return res.status(500).json({
      message: "Internal server error"
    })
  }
}

async function getCurrentUser(req, res) {
  const user = req.user;

  return res.status(200).json({
    user: {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role
    }
  });
}

async function logoutUser(req, res) {
  try {
    const token = req.cookies.token
    if (!token) {
      return res.status(401).json({ message: "Authentication required" })
    }

    const decode = await jwt.verify(token, process.env.JWT_SECRET)
    const user = await userModel.findById(decode.id);
    if (!user) {
      return res.status(401).json({ message: "Invalid or expired token" })
    }

    await redis.set(`blackList:${token}`, "true", "EX", 24 * 60 * 60)
    res.clearCookie("token", {
      httpOnly: true,
      secure: true
    })
    return res.status(200).json({
      message: "Logged out successfully"
    })
  } catch (err) {
    // console.error("Invalid or expired token", err)
    return res.status(401).json({ message: "Invalid or expired token" })
  }

}

async function getUserAddress(req, res) {
  const id = req.user.id
  const user = await userModel.findById(id).select('addresses')
  if (!user) {
    return res.status(404).json({
      message: "User not found"
    })
  }
  return res.status(200).json({
    message: "User address fetch successfully",
    addresses: user.addresses
  })
}

async function addUserAddress(req, res) {
  try {
    const id = req.user.id
    const { street, state, city, country, pincode, isDefault } = req.body
    const user = await userModel.findOneAndUpdate({ _id: id }, {
      $push: {
        addresses: {
          street,
          state,
          city,
          country,
          pincode,
          isDefault
        }
      }
    }, { new: true });
    if (!user) {
      return res.status(404).json({
        message: "User not found"
      })
    }
    return res.status(201).json({
      message: "Address added successfully",
      address: user.addresses[user.addresses.length - 1]
    })
  } catch (error) {
    return res.status(401).json({ message: "Unauthorized" })
  }


}

async function deleteUserAddress(req, res) {
  try {
    const id = req.user.id
    const { addressId } = req.params;

    const isAddressExists = await userModel.findOne({ _id: id, 'addresses._id': addressId })

    if (!isAddressExists) {
      return res.status(404).json({
        message: "Not Found"
      })
    }

    const user = await userModel.findByIdAndUpdate({ _id: id }, {
      $pull: {
        addresses: { _id: addressId }
      }
    }, { new: true })

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      })
    }

    const addressExists = await user.addresses.some(addr => addr._id.toString() == addressId)
    if (addressExists) {
      return res.status(500).json({
        message: "failed to delete address"
      })
    }

    return res.status(200).json({
      message: "Address deleted successfully",
      addresses: user.addresses
    })
  } catch (error) {
    return res.status(500).json({
      message: "Internal Server Error"
    })
  }
}

module.exports = { deleteUserAddress, addUserAddress, registerUser, loginUser, getCurrentUser, logoutUser, getUserAddress };
